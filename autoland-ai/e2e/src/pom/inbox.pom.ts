import { Page, Locator } from '@playwright/test';

export class InboxPage {
  readonly page: Page;
  readonly inboxTab: Locator;
  readonly messageList: Locator;
  readonly firstMessage: Locator;
  readonly intentTag: Locator;
  readonly sentimentTag: Locator;
  readonly priorityTag: Locator;
  readonly responseDraft: Locator;
  readonly approveDraftButton: Locator;
  readonly statusText: Locator;

  constructor(page: Page) {
    this.page = page;
    this.inboxTab = page.locator('#tab-inbox');
    this.messageList = page.locator('#inbox-list');
    this.firstMessage = page.locator('.inbox-item').first();
    this.intentTag = page.locator('#intent-tag');
    this.sentimentTag = page.locator('#sentiment-tag');
    this.priorityTag = page.locator('#priority-tag');
    this.responseDraft = page.locator('#response-draft');
    this.approveDraftButton = page.locator('#approve-draft-btn');
    this.statusText = page.locator('#inbox-status');
  }

  async selectInboxTab() {
    await this.inboxTab.click();
  }

  async loadInbox() {
    await this.page.evaluate('loadInbox()');
  }

  async selectMessage(index: number = 0) {
    await this.page.locator('.inbox-item').nth(index).click();
  }

  async approveDraft() {
    await this.approveDraftButton.click();
  }
}
