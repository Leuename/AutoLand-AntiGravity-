import { Page, Locator } from '@playwright/test';

export class CRMPage {
  readonly page: Page;
  readonly crmTab: Locator;
  readonly searchInput: Locator;
  readonly customerRows: Locator;
  readonly totalCount: Locator;
  readonly pageSizeSelect: Locator;
  readonly nextButton: Locator;
  readonly prevButton: Locator;
  readonly editPhoneInput: Locator;
  readonly saveCustomerBtn: Locator;
  readonly timeline: Locator;
  readonly kpiTotalCustomers: Locator;
  readonly kpiActiveJobs: Locator;
  readonly kpiConversionRate: Locator;

  constructor(page: Page) {
    this.page = page;
    this.crmTab = page.locator('#tab-crm');
    this.searchInput = page.locator('#crm-search');
    this.customerRows = page.locator('.customer-row');
    this.totalCount = page.locator('#crm-total-count');
    this.pageSizeSelect = page.locator('#crm-page-size');
    this.nextButton = page.locator('#crm-next-btn');
    this.prevButton = page.locator('#crm-prev-btn');
    this.editPhoneInput = page.locator('#edit-phone');
    this.saveCustomerBtn = page.locator('#save-customer-btn');
    this.timeline = page.locator('#crm-interactions-timeline');
    this.kpiTotalCustomers = page.locator('#kpi-total-customers');
    this.kpiActiveJobs = page.locator('#kpi-active-jobs');
    this.kpiConversionRate = page.locator('#kpi-conversion-rate');
  }

  async selectCRMTab() {
    await this.crmTab.click();
  }

  async search(query: string) {
    await this.searchInput.fill(query);
    await this.searchInput.press('Enter');
  }

  async setPageSize(size: string) {
    await this.pageSizeSelect.selectOption(size);
  }

  async updateCustomerPhone(customerId: string, newPhone: string) {
    await this.page.locator(`.edit-customer-btn[data-id="${customerId}"]`).click();
    await this.editPhoneInput.fill(newPhone);
    await this.saveCustomerBtn.click();
  }

  async deleteCustomer(customerId: string) {
    await this.page.locator(`.delete-customer-btn[data-id="${customerId}"]`).click();
  }

  async selectCustomerTimeline(customerId: string) {
    await this.page.locator(`.view-timeline-btn[data-id="${customerId}"]`).click();
  }
}
