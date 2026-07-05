import { test, expect } from '../../fixtures/auth.fixture';
import { InboxPage } from '../../pom/inbox.pom';
import { ApiClient } from '../../helpers/api_client';

test.describe('Tier 2: Inbox & Message Processing Boundary Cases', () => {

  test('T2.2.1: Blank Inbound Email Body and Subject', async ({ opsPage, request }) => {
    const apiClient = new ApiClient(request);
    await apiClient.sendWebhook({ sender: 'customer@autoland.ai', subject: '', body: '' });
    
    await opsPage.waitForTimeout(100);
    
    const inboxPage = new InboxPage(opsPage);
    await inboxPage.selectInboxTab();
    await inboxPage.loadInbox();
    await inboxPage.selectMessage(0);
    
    await expect(inboxPage.intentTag).toHaveText('GENERAL_INQUIRY');
  });

  test('T2.2.2: Large Email Body Payload', async ({ opsPage, request }) => {
    const apiClient = new ApiClient(request);
    const largeBody = 'A'.repeat(500000); // 500 KB payload
    
    const res = await apiClient.sendWebhook({
      sender: 'customer@autoland.ai',
      subject: 'Large email',
      body: largeBody
    });
    expect(res.status()).toBe(202);
  });

  test('T2.2.3: Emoji and Non-ASCII Characters Only', async ({ opsPage, request }) => {
    const apiClient = new ApiClient(request);
    await apiClient.sendWebhook({
      sender: 'customer@autoland.ai',
      subject: '👍🚜🌱',
      body: '👍🚜🌱🌸'
    });
    
    await opsPage.waitForTimeout(100);
    
    const inboxPage = new InboxPage(opsPage);
    await inboxPage.selectInboxTab();
    await inboxPage.loadInbox();
    await inboxPage.selectMessage(0);
    
    await expect(inboxPage.intentTag).toHaveText('GENERAL_INQUIRY');
  });

  test('T2.2.4: Celery Task Recovery on Redis Disconnect', async ({ request }) => {
    const apiClient = new ApiClient(request);
    
    // 1. Simulate Redis disconnect
    await apiClient.post('/api/v1/simulate/redis-disconnect', { enabled: true });
    
    // 2. Send email webhook -> task is accepted but queued as RETRYING
    const res = await apiClient.sendWebhook({
      sender: 'customer@autoland.ai',
      subject: 'Redis check',
      body: 'Testing worker queuing'
    });
    expect(res.status()).toBe(202);
    const { task_id } = await res.json();
    
    // 3. Verify task is in RETRYING state
    const statusRes = await apiClient.getTaskStatus(task_id);
    const statusData = await statusRes.json();
    expect(statusData.status).toBe('RETRYING');
    
    // 4. Simulate Redis recovery (reconnect)
    await apiClient.post('/api/v1/simulate/redis-disconnect', { enabled: false });
    
    // 5. Verify task is recovered and transitions to SUCCESS
    const statusRes2 = await apiClient.getTaskStatus(task_id);
    const statusData2 = await statusRes2.json();
    expect(statusData2.status).toBe('SUCCESS');
  });

  test('T2.2.5: Intent Agent Low Confidence Handling', async ({ opsPage, request }) => {
    const apiClient = new ApiClient(request);
    await apiClient.sendWebhook({
      sender: 'customer@autoland.ai',
      subject: 'Gibberish',
      body: 'xyz abc hello 12345'
    });
    
    await opsPage.waitForTimeout(100);
    
    // Check message log directly via ApiClient
    const tokenRes = await apiClient.login({ email: 'ops@autoland.ai', password: 'password123' });
    const token = (await tokenRes.json()).access_token;
    
    const messagesRes = await apiClient.getInboxMessages(token);
    const messages = await messagesRes.json();
    const gibberishMsg = messages.find((m: any) => m.subject === 'Gibberish');
    
    expect(gibberishMsg).toBeDefined();
    expect(gibberishMsg.confidence).toBeLessThan(0.5);
  });

});
