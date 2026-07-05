import { Page, Locator } from '@playwright/test';

export class QuotesPage {
  readonly page: Page;
  readonly quotesTab: Locator;
  readonly yardSizeInput: Locator;
  readonly turfTypeInput: Locator;
  readonly calculateButton: Locator;
  readonly calculatedPrice: Locator;
  readonly quoteStatus: Locator;
  readonly acceptButton: Locator;
  readonly slotSelect: Locator;
  readonly bookButton: Locator;
  readonly jobStatus: Locator;
  readonly jobDateInput: Locator;
  readonly rescheduleButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.quotesTab = page.locator('#tab-quotes');
    this.yardSizeInput = page.locator('#yard-size');
    this.turfTypeInput = page.locator('#turf-type');
    this.calculateButton = page.locator('#calculate-quote-btn');
    this.calculatedPrice = page.locator('#calculated-price');
    this.quoteStatus = page.locator('#quote-status');
    this.acceptButton = page.locator('#accept-quote-btn');
    this.slotSelect = page.locator('#slot-select');
    this.bookButton = page.locator('#book-job-btn');
    this.jobStatus = page.locator('#job-status');
    this.jobDateInput = page.locator('#job-date-input');
    this.rescheduleButton = page.locator('#reschedule-job-btn');
  }

  async selectQuotesTab() {
    await this.quotesTab.click();
  }

  async requestQuote(yardSize: string, turfType: string) {
    await this.yardSizeInput.fill(yardSize);
    await this.turfTypeInput.fill(turfType);
    await this.calculateButton.click();
  }

  async acceptQuote() {
    await this.acceptButton.click();
  }

  async bookSlot(slotValue: string) {
    await this.slotSelect.selectOption(slotValue);
    await this.bookButton.click();
  }

  async rescheduleJob(newDate: string) {
    await this.jobDateInput.fill(newDate);
    await this.rescheduleButton.click();
  }
}
