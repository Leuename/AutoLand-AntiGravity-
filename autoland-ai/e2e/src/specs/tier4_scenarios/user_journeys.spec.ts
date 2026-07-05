import { test, expect } from '../../fixtures/auth.fixture';
import { LoginPage } from '../../pom/login.pom';
import { InboxPage } from '../../pom/inbox.pom';
import { QuotesPage } from '../../pom/quotes.pom';
import { InvoicingPage } from '../../pom/invoicing.pom';
import { CRMPage } from '../../pom/crm.pom';
import { ChatbotPage } from '../../pom/chatbot.pom';
import { ApiClient } from '../../helpers/api_client';

test.describe('Tier 4: Real-World Journeys', () => {

  test('T4.1: Standard Customer Journey: From Email Inquiry to Booking', async ({ opsPage, page }) => {
    const apiClient = new ApiClient(opsPage.request);
    
    // 1. Ingest email enquiry
    await apiClient.sendWebhook({
      sender: 'new_prospect@example.com',
      subject: 'Quote query',
      body: 'Hello, I have a 1,500 sq ft front lawn in Austin. I would like to get a quote for a weekly mowing service.'
    });
    
    await opsPage.waitForTimeout(100);

    // 2. Ops views Inbox and approves draft
    const inboxPage = new InboxPage(opsPage);
    await inboxPage.selectInboxTab();
    await inboxPage.loadInbox();
    await inboxPage.selectMessage(0);
    
    await expect(inboxPage.intentTag).toHaveText('QUOTE_REQUEST');
    await expect(inboxPage.responseDraft).toContainText('$95.00');
    await inboxPage.approveDraft();
    
    // 3. Customer registers and accepts quote
    const loginPage = new LoginPage(page);
    await loginPage.navigate();
    const custEmail = `new_prospect_${Date.now()}@example.com`;
    await loginPage.register('Prospect Cust', custEmail, 'password123');
    
    const quotesPage = new QuotesPage(page);
    await quotesPage.selectQuotesTab();
    
    // Customer calculates estimate for 1500 sq ft
    await quotesPage.requestQuote('1500', 'Bermuda');
    await quotesPage.acceptQuote();
    
    // Customer books Friday 9 AM slot
    await quotesPage.bookSlot('2026-07-10T09:00:00Z');
    await expect(quotesPage.jobStatus).toContainText('SCHEDULED');
  });

  test('T4.2: Urgent Customer Escalation: Delayed Crew Recovery', async ({ opsPage, request }) => {
    const apiClient = new ApiClient(request);
    
    // Book a job first to make the test self-contained
    const tokenResCust = await apiClient.login({ email: 'customer@autoland.ai', password: 'password123' });
    const tokenCust = (await tokenResCust.json()).access_token;
    const qRes = await apiClient.calculateQuote({ yardSize: 1500, turfType: 'Bermuda' });
    const quote = await qRes.json();
    await apiClient.acceptQuote(quote.id, tokenCust);
    await apiClient.bookJob({ quoteId: quote.id, slot: '2026-07-10T10:00:00Z' }, tokenCust);
    
    // 1. Customer sends frustrated email
    await apiClient.sendWebhook({
      sender: 'customer@autoland.ai',
      subject: 'Crew No Show',
      body: 'Your crew was supposed to show up at 10 AM today and it\'s now 3 PM! No one has arrived. I want this resolved or I\'ll cancel!'
    });
    
    await opsPage.waitForTimeout(100);

    // 2. Ops reads inbox, notices CRITICAL priority
    const inboxPage = new InboxPage(opsPage);
    await inboxPage.selectInboxTab();
    await inboxPage.loadInbox();
    await inboxPage.selectMessage(0);
    
    await expect(inboxPage.intentTag).toHaveText('ESCALATION');
    await expect(inboxPage.priorityTag).toHaveText('CRITICAL');
    
    // 3. Ops reschedules job to Crew B (same-day recovery)
    const quotesPage = new QuotesPage(opsPage);
    await quotesPage.selectQuotesTab();
    
    // Book/Update job slot to evening slot
    await quotesPage.rescheduleJob('2026-07-04T17:00:00Z');
    await expect(quotesPage.jobStatus).toContainText('Rescheduled Successfully');
  });

  test('T4.3: Fully Automated Monthly Billing & Collection', async ({ customerPage, opsPage, request }) => {
    const apiClient = new ApiClient(request);
    
    // Book a job first to make the test self-contained
    const tokenResCust = await apiClient.login({ email: 'customer@autoland.ai', password: 'password123' });
    const tokenCust = (await tokenResCust.json()).access_token;
    const qRes = await apiClient.calculateQuote({ yardSize: 1500, turfType: 'Bermuda' });
    const quote = await qRes.json();
    await apiClient.acceptQuote(quote.id, tokenCust);
    await apiClient.bookJob({ quoteId: quote.id, slot: '2026-07-10T14:00:00Z' }, tokenCust);

    const tokenRes = await apiClient.login({ email: 'ops@autoland.ai', password: 'password123' });
    const tokenOps = (await tokenRes.json()).access_token;
    
    // 1. Ops completes active jobs
    const invoicingPage = new InvoicingPage(opsPage);
    await invoicingPage.selectInvoicingTab();
    await invoicingPage.loadInvoices();
    
    // Get jobs list and complete them
    const jobsRes = await apiClient.getJobs(tokenOps);
    const jobs = await jobsRes.json();
    for (const job of jobs) {
      if (job.status === 'SCHEDULED') {
        await apiClient.completeJob(job.id, tokenOps);
      }
    }
    
    // 2. Customer views monthly invoice & submits payment
    const invoicingPageCust = new InvoicingPage(customerPage);
    await invoicingPageCust.selectInvoicingTab();
    await invoicingPageCust.loadInvoices();
    await invoicingPageCust.viewInvoice(invoicingPageCust.page.url().includes('customer') ? 'customer' : '');
    
    await invoicingPageCust.payInvoice('4111222233334444', '12/28', '123');
    await expect(invoicingPageCust.paymentStatus).toHaveText('PAID');
    
    // 3. Verify revenue metric updates in CRM KPIs
    const crmPage = new CRMPage(opsPage);
    await crmPage.selectCRMTab();
    await expect(crmPage.kpiActiveJobs).toHaveText('0');
  });

  test('T4.4: Support Chatbot RAG Resolution and Scheduling Transition', async ({ customerPage }) => {
    const chatbotPage = new ChatbotPage(customerPage);
    await chatbotPage.selectChatbotTab();
    
    // Ask support question
    await chatbotPage.sendQuery('What is your fertilizer formula?');
    await expect(chatbotPage.chatMessages.last()).toContainText('selective post-emergent');
    await expect(chatbotPage.citations.first()).toHaveText('Source: Austin Lawn Care Guide');
    
    // Transition to quote directly in chat
    await chatbotPage.sendQuery('Can I book a treatment for my lawn?');
    await expect(chatbotPage.chatMessages.last()).toContainText('Price: $120');
  });

  test('T4.5: System Prompts Maintenance & Output Self-Correction', async ({ adminPage, request }) => {
    const apiClient = new ApiClient(request);
    const tokenRes = await apiClient.login({ email: 'admin@autoland.ai', password: 'password123' });
    const token = (await tokenRes.json()).access_token;
    
    // Admin publishes new prompt version
    await apiClient.updatePrompt(token, { name: 'QuoteAgent', content: 'Base quote calculations...', version: '1.2.0' });
    
    // Calculation succeeds automatically via backend validators
    const calcRes = await apiClient.calculateQuote({ yardSize: 4000, turfType: 'Bermuda' });
    expect(calcRes.status()).toBe(200);
    const data = await calcRes.json();
    expect(data.price).toBe(120.00);
  });

});
