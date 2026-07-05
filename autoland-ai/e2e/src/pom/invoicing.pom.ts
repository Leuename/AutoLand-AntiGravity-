import { Page, Locator } from '@playwright/test';

export class InvoicingPage {
  readonly page: Page;
  readonly invoicingTab: Locator;
  readonly invoiceRows: Locator;
  readonly itemizedRows: Locator;
  readonly subtotal: Locator;
  readonly tax: Locator;
  readonly grandTotal: Locator;
  readonly pdfLink: Locator;
  readonly adjustmentInput: Locator;
  readonly applyAdjustmentButton: Locator;
  readonly payInvoiceBtn: Locator;
  readonly ccNumberInput: Locator;
  readonly ccExpiryInput: Locator;
  readonly ccCvvInput: Locator;
  readonly submitPaymentBtn: Locator;
  readonly paymentStatus: Locator;

  constructor(page: Page) {
    this.page = page;
    this.invoicingTab = page.locator('#tab-invoicing');
    this.invoiceRows = page.locator('.invoice-row');
    this.itemizedRows = page.locator('.invoice-item-row');
    this.subtotal = page.locator('#invoice-subtotal');
    this.tax = page.locator('#invoice-tax');
    this.grandTotal = page.locator('#invoice-grand-total');
    this.pdfLink = page.locator('#invoice-pdf-link');
    this.adjustmentInput = page.locator('#invoice-adjustment-input');
    this.applyAdjustmentButton = page.locator('#invoice-adjustment-btn');
    this.payInvoiceBtn = page.locator('#pay-invoice-btn');
    this.ccNumberInput = page.locator('#cc-number');
    this.ccExpiryInput = page.locator('#cc-expiry');
    this.ccCvvInput = page.locator('#cc-cvv');
    this.submitPaymentBtn = page.locator('#submit-payment-btn');
    this.paymentStatus = page.locator('#payment-status');
  }

  async selectInvoicingTab() {
    await this.invoicingTab.click();
  }

  async loadInvoices() {
    await this.page.evaluate('loadInvoices()');
  }

  async completeJob(jobId?: string) {
    if (jobId && jobId !== 'ops' && jobId !== 'admin' && jobId !== 'customer') {
      await this.page.locator(`.complete-job-btn[data-id="${jobId}"]`).click();
    } else {
      await this.page.locator('.complete-job-btn').first().click();
    }
  }

  async applyAdjustment(amount: string) {
    await this.adjustmentInput.fill(amount);
    await this.applyAdjustmentButton.click();
  }

  async viewInvoice(invoiceId?: string) {
    if (invoiceId && invoiceId.startsWith('inv_')) {
      await this.page.locator(`.view-invoice-btn[data-id="${invoiceId}"]`).click();
    } else {
      await this.page.locator('.view-invoice-btn').first().click();
    }
  }

  async payInvoice(cc: string, exp: string, cvv: string) {
    await this.payInvoiceBtn.click();
    await this.ccNumberInput.fill(cc);
    await this.ccExpiryInput.fill(exp);
    await this.ccCvvInput.fill(cvv);
    await this.submitPaymentBtn.click();
  }
}
