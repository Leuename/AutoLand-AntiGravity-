import { test, expect } from '../../fixtures/auth.fixture';
import { ChatbotPage } from '../../pom/chatbot.pom';
import { QuotesPage } from '../../pom/quotes.pom';
import { InvoicingPage } from '../../pom/invoicing.pom';
import { CRMPage } from '../../pom/crm.pom';
import { PromptsPage } from '../../pom/prompts.pom';
import { ApiClient } from '../../helpers/api_client';

test.describe('Tier 3: Cross-Feature Combinations', () => {

  test('T3.1: JWT RBAC Integration with AI Agent Execution (Auth + Agents)', async ({ request }) => {
    const apiClient = new ApiClient(request);
    
    // Unauthenticated request to chatbot query -> returns 401
    const unauthRes = await apiClient.queryChatbot({ query: 'Hello' }, '');
    expect(unauthRes.status()).toBe(401);
    
    // Authenticated customer request to chatbot -> succeeds
    const tokenRes = await apiClient.login({ email: 'customer@autoland.ai', password: 'password123' });
    const token = (await tokenRes.json()).access_token;
    
    const authRes = await apiClient.queryChatbot({ query: 'What fertilizer do you use?' }, token);
    expect(authRes.status()).toBe(200);
  });

  test('T3.2: API + Database + pgvector Document RAG Flow (API + DB + Vector)', async ({ adminPage, customerPage }) => {
    // 1. Admin uploads document chunk
    const chatbotPageAdmin = new ChatbotPage(adminPage);
    await chatbotPageAdmin.selectChatbotTab();
    
    const docTitle = `Special Crew Policy ${Date.now()}`;
    await chatbotPageAdmin.uploadKnowledgeDoc(
      'Our crews use eco-friendly electric lawn mowers for noise reduction in residential zones.',
      docTitle
    );
    await expect(chatbotPageAdmin.uploadStatus).toHaveText('Document chunked and embedded successfully!');
    
    // 2. Customer asks chatbot about it
    const chatbotPageCust = new ChatbotPage(customerPage);
    await chatbotPageCust.selectChatbotTab();
    await chatbotPageCust.sendQuery('What kind of lawn mowers do your crews use?');
    
    await expect(chatbotPageCust.chatMessages.last()).toContainText('eco-friendly electric');
    await expect(chatbotPageCust.citations.first()).toHaveText(`Source: ${docTitle}`);
  });

  test('T3.3: AI Email Parser, Sentiment Tagging, and Escalation Task Chain (Inbox + Sentiment + Escalation + Celery)', async ({ opsPage, request }) => {
    const apiClient = new ApiClient(request);
    
    // Angry email webhook triggers processing chain
    await apiClient.sendWebhook({
      sender: 'customer@autoland.ai',
      subject: 'Terrible Service',
      body: 'I want to cancel my subscription right now because your crew did not show up!'
    });
    
    await opsPage.waitForTimeout(100);
    
    // Verify priority is CRITICAL and status is ESCALATED
    const tokenRes = await apiClient.login({ email: 'ops@autoland.ai', password: 'password123' });
    const token = (await tokenRes.json()).access_token;
    
    const messagesRes = await apiClient.getInboxMessages(token);
    const messages = await messagesRes.json();
    const criticalMsg = messages.find((m: any) => m.subject === 'Terrible Service');
    
    expect(criticalMsg).toBeDefined();
    expect(criticalMsg.priority).toBe('CRITICAL');
    expect(criticalMsg.sentiment).toBe('FRUSTRATED');
    expect(criticalMsg.status).toBe('ESCALATED');
  });

  test('T3.4: Job Scheduling, CRM History, and Calendar Sync (Scheduling + CRM + Celery)', async ({ customerPage, opsPage }) => {
    // 1. Customer books slot
    const quotesPage = new QuotesPage(customerPage);
    await quotesPage.selectQuotesTab();
    await quotesPage.requestQuote('2000', 'Bermuda');
    await quotesPage.acceptQuote();
    await quotesPage.bookSlot('2026-07-12T09:00:00Z');
    
    // 2. Ops checks CRM timeline logs for Customer User to verify sync
    const crmPage = new CRMPage(opsPage);
    await crmPage.selectCRMTab();
    await crmPage.search('Customer User');
    await crmPage.selectCustomerTimeline('cust_id');
    
    await expect(crmPage.timeline).toContainText('Booked job');
  });

  test('T3.5: Job Completion, Invoice Calculation, and Payment Lifecycles (CRM + Invoicing + Webhook)', async ({ customerPage, opsPage, request }) => {
    const apiClient = new ApiClient(request);
    const tokenResCust = await apiClient.login({ email: 'customer@autoland.ai', password: 'password123' });
    const tokenCust = (await tokenResCust.json()).access_token;
    
    // Book a job first
    const qRes = await apiClient.calculateQuote({ yardSize: 1500, turfType: 'Bermuda' });
    const quote = await qRes.json();
    await apiClient.acceptQuote(quote.id, tokenCust);
    const jRes = await apiClient.bookJob({ quoteId: quote.id, slot: '2026-07-10T14:00:00Z' }, tokenCust);
    const job = await jRes.json();
    
    // 1. Ops completes job
    const invoicingPage = new InvoicingPage(opsPage);
    await invoicingPage.selectInvoicingTab();
    await invoicingPage.loadInvoices();
    await invoicingPage.completeJob(job.id);
    
    // Fetch the actual invoice ID for this job
    const invoicesRes = await apiClient.getInvoices(tokenCust);
    const invoices = await invoicesRes.json();
    const invoice = invoices.find((inv: any) => inv.jobId === job.id);
    const invoiceId = invoice ? invoice.id : undefined;
    
    // 2. Customer pays invoice
    const invoicingPageCust = new InvoicingPage(customerPage);
    await invoicingPageCust.selectInvoicingTab();
    await invoicingPageCust.loadInvoices();
    await invoicingPageCust.viewInvoice(invoiceId); // View details
    await invoicingPageCust.payInvoice('4111222233334444', '12/28', '123');
    
    await expect(invoicingPageCust.paymentStatus).toHaveText('PAID');
  });

  test('T3.6: Prompt Upgrades, Validation Guardrails, and Fallback Engine (DB Prompt Engine + Output Validator)', async ({ adminPage, request }) => {
    const apiClient = new ApiClient(request);
    const tokenRes = await apiClient.login({ email: 'admin@autoland.ai', password: 'password123' });
    const token = (await tokenRes.json()).access_token;
    
    // Admin posts an invalid prompt format (e.g. contains 'invalid_format')
    // Verification engine catches it and returns 422
    const res = await apiClient.updatePrompt(token, { name: 'QuoteAgent', content: 'Bad template content', version: 'invalid_format_v2' });
    expect(res.status()).toBe(422);
  });

});
