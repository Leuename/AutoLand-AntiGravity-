import { test, expect } from '../../fixtures/auth.fixture';
import { InvoicingPage } from '../../pom/invoicing.pom';
import { QuotesPage } from '../../pom/quotes.pom';
import { ApiClient } from '../../helpers/api_client';

test.describe('Tier 1: AI Invoicing & Billing Lifecycle', () => {

  test('T1.5.1: Job Completion Trigger', async ({ customerPage, opsPage }) => {
    // 1. Customer books a job
    const quotesPage = new QuotesPage(customerPage);
    await quotesPage.selectQuotesTab();
    await quotesPage.requestQuote('2000', 'Bermuda');
    await quotesPage.acceptQuote();
    await quotesPage.bookSlot('2026-07-10T11:00:00Z');
    
    // 2. Ops opens invoicing/jobs tab to complete the job
    const invoicingPage = new InvoicingPage(opsPage);
    await invoicingPage.selectInvoicingTab();
    await invoicingPage.loadInvoices(); // fetches list
    
    // Find scheduled job and complete it
    await invoicingPage.completeJob(invoicingPage.page.url().includes('ops') ? 'ops' : ''); // Complete the job in UI
    
    // Invoices list will update to show the generated invoice
    await expect(invoicingPage.invoiceRows.first()).toBeVisible();
  });

  test('T1.5.2: Invoice Agent Itemization', async ({ opsPage, request }) => {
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
    
    // Click view details
    await invoicingPage.viewInvoice(invoicingPage.page.url().includes('ops') ? 'ops' : '');
    await expect(invoicingPage.itemizedRows.first()).toContainText('Lawn Mowing');
  });

  test('T1.5.3: Tax and Grand Total Calculations', async ({ opsPage, request }) => {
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
    
    const sub = await invoicingPage.subtotal.innerText();
    const tax = await invoicingPage.tax.innerText();
    const total = await invoicingPage.grandTotal.innerText();
    
    const subVal = parseFloat(sub.replace('$', ''));
    const taxVal = parseFloat(tax.replace('$', ''));
    const totalVal = parseFloat(total.replace('$', ''));
    
    expect(Math.abs(subVal * 0.0825 - taxVal)).toBeLessThan(0.01);
    expect(Math.abs(subVal + taxVal - totalVal)).toBeLessThan(0.01);
  });

  test('T1.5.4: PDF Generation and Storage', async ({ opsPage, request }) => {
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
    
    await expect(invoicingPage.pdfLink).toBeVisible();
    await expect(invoicingPage.pdfLink).toHaveAttribute('href', /.*\/invoices\/pdf\/.*/);
  });

  test('T1.5.5: Payment Status Transition', async ({ customerPage, opsPage, request }) => {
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

    // 1. Customer views invoice and pays
    const invoicingPageCust = new InvoicingPage(customerPage);
    await invoicingPageCust.selectInvoicingTab();
    await invoicingPageCust.loadInvoices();
    
    await invoicingPageCust.viewInvoice(invoicingPageCust.page.url().includes('customer') ? 'customer' : '');
    await invoicingPageCust.payInvoice('4111222233334444', '12/28', '123');
    
    await expect(invoicingPageCust.paymentStatus).toHaveText('PAID');
  });

});
