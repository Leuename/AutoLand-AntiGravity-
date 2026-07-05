import { test, expect } from '../../fixtures/auth.fixture';
import { InboxPage } from '../../pom/inbox.pom';
import { ApiClient } from '../../helpers/api_client';

test.describe('Tier 1: AI Inbox & Message Processing', () => {

  test('T1.2.1: Inbound Email Webhook Ingestion', async ({ request }) => {
    const apiClient = new ApiClient(request);
    const webhookRes = await apiClient.sendWebhook({
      sender: 'customer@autoland.ai',
      subject: 'Lawn service inquiry',
      body: 'I would like to inquire about lawn services.'
    });
    
    expect(webhookRes.status()).toBe(202);
    const body = await webhookRes.json();
    expect(body.task_id).toBeDefined();
    
    // Poll task status until complete
    let taskStatus = 'PENDING';
    for (let i = 0; i < 5; i++) {
      await new Promise(r => setTimeout(r, 20));
      const taskRes = await apiClient.getTaskStatus(body.task_id);
      const taskData = await taskRes.json();
      taskStatus = taskData.status;
      if (taskStatus === 'SUCCESS') break;
    }
    expect(taskStatus).toBe('SUCCESS');
  });

  test('T1.2.2: Intent Agent Classification', async ({ opsPage, request }) => {
    const apiClient = new ApiClient(request);
    
    // Send quote request email
    await apiClient.sendWebhook({
      sender: 'customer@autoland.ai',
      subject: 'Quote',
      body: 'I want to request a quote for my back yard mowing.'
    });
    
    // Give background processing a moment
    await opsPage.waitForTimeout(100);
    
    const inboxPage = new InboxPage(opsPage);
    await inboxPage.selectInboxTab();
    await inboxPage.loadInbox(); // UI fetches latest
    await inboxPage.selectMessage(0); // Select first message
    
    await expect(inboxPage.intentTag).toHaveText('QUOTE_REQUEST');
  });

  test('T1.2.3: Sentiment Agent Classification', async ({ opsPage, request }) => {
    const apiClient = new ApiClient(request);
    
    await apiClient.sendWebhook({
      sender: 'customer@autoland.ai',
      subject: 'Missed visit',
      body: 'I am very disappointed that your crew didn\'t show up yesterday.'
    });
    
    await opsPage.waitForTimeout(100);
    
    const inboxPage = new InboxPage(opsPage);
    await inboxPage.selectInboxTab();
    await inboxPage.loadInbox();
    await inboxPage.selectMessage(0);
    
    await expect(inboxPage.sentimentTag).toHaveText('FRUSTRATED');
  });

  test('T1.2.4: Email Agent Response Generation', async ({ opsPage, request }) => {
    const apiClient = new ApiClient(request);
    
    await apiClient.sendWebhook({
      sender: 'customer@autoland.ai',
      subject: 'Estimate',
      body: 'I need a mowing service quote.'
    });
    
    await opsPage.waitForTimeout(100);
    
    const inboxPage = new InboxPage(opsPage);
    await inboxPage.selectInboxTab();
    await inboxPage.loadInbox();
    await inboxPage.selectMessage(0);
    
    await expect(inboxPage.responseDraft).not.toBeEmpty();
    await expect(inboxPage.responseDraft).toContainText('$95.00');
  });

  test('T1.2.5: Escalation Agent Triggering', async ({ opsPage, request }) => {
    const apiClient = new ApiClient(request);
    
    await apiClient.sendWebhook({
      sender: 'customer@autoland.ai',
      subject: 'Angry Customer',
      body: 'I am disappointed and want to cancel my service immediately.'
    });
    
    await opsPage.waitForTimeout(100);
    
    const inboxPage = new InboxPage(opsPage);
    await inboxPage.selectInboxTab();
    await inboxPage.loadInbox();
    await inboxPage.selectMessage(0);
    
    await expect(inboxPage.priorityTag).toHaveText('CRITICAL');
    await expect(inboxPage.sentimentTag).toHaveText('FRUSTRATED');
  });

});
