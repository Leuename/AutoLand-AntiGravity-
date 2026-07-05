import { Page, Locator } from '@playwright/test';

export class ChatbotPage {
  readonly page: Page;
  readonly chatbotTab: Locator;
  readonly queryInput: Locator;
  readonly sendButton: Locator;
  readonly chatMessages: Locator;
  readonly citations: Locator;
  readonly loadingIndicator: Locator;
  readonly documentInput: Locator;
  readonly uploadButton: Locator;
  readonly uploadStatus: Locator;

  constructor(page: Page) {
    this.page = page;
    this.chatbotTab = page.locator('#tab-chatbot');
    this.queryInput = page.locator('#chat-query');
    this.sendButton = page.locator('#chat-send-btn');
    this.chatMessages = page.locator('.chat-message');
    this.citations = page.locator('.chat-citation');
    this.loadingIndicator = page.locator('#chat-loading');
    this.documentInput = page.locator('#knowledge-upload-input');
    this.uploadButton = page.locator('#knowledge-upload-btn');
    this.uploadStatus = page.locator('#knowledge-upload-status');
  }

  async selectChatbotTab() {
    await this.chatbotTab.click();
  }

  async sendQuery(query: string) {
    await this.queryInput.fill(query);
    await this.sendButton.click();
  }

  async uploadKnowledgeDoc(content: string, name: string) {
    await this.documentInput.fill(content);
    // Let's assume we have a name field too
    await this.page.fill('#knowledge-upload-name', name);
    await this.uploadButton.click();
  }
}
