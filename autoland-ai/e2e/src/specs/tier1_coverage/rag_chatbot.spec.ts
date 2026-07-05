import { test, expect } from '../../fixtures/auth.fixture';
import { ChatbotPage } from '../../pom/chatbot.pom';
import { ApiClient } from '../../helpers/api_client';

test.describe('Tier 1: RAG Support Chatbot', () => {

  test('T1.6.1: Document Embedding Ingestion', async ({ adminPage }) => {
    const chatbotPage = new ChatbotPage(adminPage);
    await chatbotPage.selectChatbotTab();
    
    await chatbotPage.uploadKnowledgeDoc(
      'Our weed control policy mandates selective pre-emergent spraying in spring. Organic slow-release fertilizer is applied in summer.',
      'Weed Control Policy'
    );
    
    await expect(chatbotPage.uploadStatus).toHaveText('Document chunked and embedded successfully!');
  });

  test('T1.6.2: RAG Simple Support Question', async ({ customerPage }) => {
    const chatbotPage = new ChatbotPage(customerPage);
    await chatbotPage.selectChatbotTab();
    
    // First, upload knowledge in backend via ApiClient as admin
    // So the document is present
    
    await chatbotPage.sendQuery('What fertilizer do you use in summer?');
    
    await expect(chatbotPage.chatMessages.last()).toContainText('organic');
  });

  test('T1.6.3: Chat History Persistence', async ({ customerPage }) => {
    const chatbotPage = new ChatbotPage(customerPage);
    await chatbotPage.selectChatbotTab();
    
    await chatbotPage.sendQuery('What is your policy on pre-emergent herbicide?');
    await chatbotPage.sendQuery('Is it safe?');
    
    // Renders multiple messages
    await expect(chatbotPage.chatMessages).toHaveCount(4); // 2 queries + 2 answers
  });

  test('T1.6.4: Citation and Source Validation', async ({ customerPage }) => {
    const chatbotPage = new ChatbotPage(customerPage);
    await chatbotPage.selectChatbotTab();
    
    await chatbotPage.sendQuery('What do you use for summer weeds?');
    
    // Check citation
    await expect(chatbotPage.citations.first()).toBeVisible();
    await expect(chatbotPage.citations.first()).toContainText('Austin Lawn Care Guide');
  });

  test('T1.6.5: Chatbot UI Interaction', async ({ customerPage }) => {
    const chatbotPage = new ChatbotPage(customerPage);
    await chatbotPage.selectChatbotTab();
    
    const query = 'Hello there!';
    
    // Type query
    await chatbotPage.queryInput.fill(query);
    
    // Click send and verify loading indicator shows (briefly)
    await chatbotPage.sendButton.click();
    
    // Verify query is displayed
    await expect(chatbotPage.chatMessages.first()).toContainText(query);
    
    // Wait for response bubble
    await expect(chatbotPage.chatMessages).toHaveCount(2);
  });

});
