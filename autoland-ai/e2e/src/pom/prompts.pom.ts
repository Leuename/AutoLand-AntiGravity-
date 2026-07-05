import { Page, Locator } from '@playwright/test';

export class PromptsPage {
  readonly page: Page;
  readonly promptsTab: Locator;
  readonly promptSelect: Locator;
  readonly promptContentInput: Locator;
  readonly promptVersionInput: Locator;
  readonly savePromptBtn: Locator;
  readonly statusMessage: Locator;

  constructor(page: Page) {
    this.page = page;
    this.promptsTab = page.locator('#tab-prompts');
    this.promptSelect = page.locator('#prompt-select');
    this.promptContentInput = page.locator('#prompt-content-input');
    this.promptVersionInput = page.locator('#prompt-version-input');
    this.savePromptBtn = page.locator('#save-prompt-btn');
    this.statusMessage = page.locator('#prompt-status-msg');
  }

  async selectPromptsTab() {
    await this.promptsTab.click();
  }

  async selectPrompt(name: string) {
    await this.promptSelect.selectOption(name);
  }

  async updatePrompt(content: string, version: string) {
    await this.promptContentInput.fill(content);
    await this.promptVersionInput.fill(version);
    await this.savePromptBtn.click();
  }
}
