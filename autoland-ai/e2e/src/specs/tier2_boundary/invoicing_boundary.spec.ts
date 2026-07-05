import { test, expect } from '../../fixtures/auth.fixture';
import { InvoicingPage } from '../../pom/invoicing.pom';
import { ApiClient } from '../../helpers/api_client';

test.describe('Tier 2: Invoicing Boundary Cases', () => {

  test('T2.5.1: Negative Custom Price Line Items', async ({ opsPage, request }) => {
    const apiClient = new ApiClient(request);
    const tokenRes = await apiClient.login({ email: 'customer@autoland.ai', password: 'password123' });
    const token = (await tokenRes.json()).access_token;
    const qRes = await apiClient.calculateQuote({ yardSize: 1500, turfType: 'Bermuda' });
    const quote = await qRes.json();
    await apiClient.acceptQuote(quote.id, token);
    const jRes = await apiClient.bookJob({ quoteId: quote.id, slot: '2026-07-10T14:00:00Z' }, token);
    const job = await jRes.json();
    const tokenResOps = await apiClient.login({ email: 'ops@autoland.ai', password: 'password123' });
    const tokenOps = (await tokenResOps.json()).access_token;
    await apiClient.completeJob(job.id, tokenOps);

    const invoicingPage = new InvoicingPage(opsPage);
    await invoicingPage.selectInvoicingTab();
    await invoicingPage.loadInvoices();
    await invoicingPage.viewInvoice(invoicingPage.page.url().includes('ops') ? 'ops' : '');
    
    // Apply huge negative adjustment (-1000) on a standard invoice which makes it negative -> 400 Bad Request
    invoicingPage.page.on('dialog', async dialog => {
      expect(dialog.message()).toContain('cannot be negative');
      await dialog.accept();
    });
    
    await invoicingPage.applyAdjustment('-1000');
  });

  test('T2.5.2: Invoicing a Job with No Logged Tasks', async ({ request }) => {
    const apiClient = new ApiClient(request);
    const tokenRes = await apiClient.login({ email: 'ops@autoland.ai', password: 'password123' });
    const token = (await tokenRes.json()).access_token;
    
    // Attempting to complete a job ID that doesn't exist or is empty
    const res = await apiClient.completeJob('job_invalid', token);
    expect(res.status()).toBe(404);
  });

  test('T2.5.3: Duplicate Invoice Generation Prevention', async ({ request }) => {
    const apiClient = new ApiClient(request);
    const tokenRes = await apiClient.login({ email: 'ops@autoland.ai', password: 'password123' });
    const token = (await tokenRes.json()).access_token;
    
    // Find first job
    const jobsRes = await apiClient.getJobs(token);
    const jobs = await jobsRes.json();
    const completedJob = jobs.find((j: any) => j.status === 'COMPLETED');
    
    if (completedJob) {
      // Re-trigger completion for same completed job ID -> check conflict or safe return
      const res = await apiClient.completeJob(completedJob.id, token);
      expect(res.status()).toBe(200); // Handled by returning already generated invoice or updating status
    }
  });

  test('T2.5.4: Payment Gateway Timeout Retry', async ({ customerPage, request }) => {
    const apiClient = new ApiClient(request);
    const tokenRes = await apiClient.login({ email: 'customer@autoland.ai', password: 'password123' });
    const token = (await tokenRes.json()).access_token;
    const qRes = await apiClient.calculateQuote({ yardSize: 1500, turfType: 'Bermuda' });
    const quote = await qRes.json();
    await apiClient.acceptQuote(quote.id, token);
    const jRes = await apiClient.bookJob({ quoteId: quote.id, slot: '2026-07-10T14:00:00Z' }, token);
    const job = await jRes.json();
    const tokenResOps = await apiClient.login({ email: 'ops@autoland.ai', password: 'password123' });
    const tokenOps = (await tokenResOps.json()).access_token;
    await apiClient.completeJob(job.id, tokenOps);

    const invoicingPage = new InvoicingPage(customerPage);
    await invoicingPage.selectInvoicingTab();
    await invoicingPage.loadInvoices();
    await invoicingPage.viewInvoice(invoicingPage.page.url().includes('customer') ? 'customer' : '');
    
    // Use card number beginning with 504 to simulate gateway timeout error
    await invoicingPage.payInvoice('5041222233334444', '12/28', '123');
    
    await expect(invoicingPage.paymentStatus).toContainText('Timeout');
  });

  test('T2.5.5: Expired / Overdue Cron Check', async ({ request }) => {
    const apiClient = new ApiClient(request);
    const tokenRes = await apiClient.login({ email: 'ops@autoland.ai', password: 'password123' });
    const token = (await tokenRes.json()).access_token;
    
    // 1. Create a job and complete it to generate a SENT invoice
    const qRes = await apiClient.calculateQuote({ yardSize: 1000, turfType: 'Bermuda' });
    const quote = await qRes.json();
    const tokenResCust = await apiClient.login({ email: 'customer@autoland.ai', password: 'password123' });
    const tokenCust = (await tokenResCust.json()).access_token;
    await apiClient.acceptQuote(quote.id, tokenCust);
    const jRes = await apiClient.bookJob({ quoteId: quote.id, slot: '2026-07-10T14:00:00Z' }, tokenCust);
    const job = await jRes.json();
    await apiClient.completeJob(job.id, token);
    
    // 2. Fetch the newly created invoice
    const invoicesRes = await apiClient.getInvoices(token);
    const invoices = await invoicesRes.json();
    const invoice = invoices.find((inv: any) => inv.jobId === job.id);
    expect(invoice).toBeDefined();
    expect(invoice.status).toBe('SENT');
    
    // 3. Backdate the invoice using our simulation endpoint
    await apiClient.post('/api/v1/simulate/backdate-invoice', { invoiceId: invoice.id });
    
    // 4. Trigger cron overdue check
    await apiClient.post('/api/v1/cron/check-overdue', {});
    
    // 5. Fetch invoice again and verify status is OVERDUE
    const verifyRes = await apiClient.getInvoice(invoice.id, token);
    const verifyInvoice = await verifyRes.json();
    expect(verifyInvoice.status).toBe('OVERDUE');
  });

});
