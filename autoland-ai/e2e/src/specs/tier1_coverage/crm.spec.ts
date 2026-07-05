import { test, expect } from '../../fixtures/auth.fixture';
import { CRMPage } from '../../pom/crm.pom';
import { ApiClient } from '../../helpers/api_client';

test.describe('Tier 1: Operations CRM', () => {

  test('T1.4.1: Paginated Customer List API', async ({ opsPage }) => {
    const crmPage = new CRMPage(opsPage);
    await crmPage.selectCRMTab();
    
    // Page size dropdown select 5
    await crmPage.setPageSize('5');
    await expect(crmPage.customerRows).toHaveCount(5);
    
    // Check total count is displayed
    await expect(crmPage.totalCount).not.toHaveText('0');
  });

  test('T1.4.2: Customer Searching and Filtering', async ({ opsPage }) => {
    const crmPage = new CRMPage(opsPage);
    await crmPage.selectCRMTab();
    
    // Search for "Customer User"
    await crmPage.search('Customer User');
    await expect(crmPage.customerRows).toHaveCount(1);
  });

  test('T1.4.3: Customer Profile Updates', async ({ opsPage }) => {
    const crmPage = new CRMPage(opsPage);
    await crmPage.selectCRMTab();
    await crmPage.search('Customer User');
    
    // Update phone number
    const newPhone = `512-555-${Math.floor(1000 + Math.random() * 9000)}`;
    await crmPage.updateCustomerPhone('cust_id', newPhone);
    
    // Search again and check phone
    await crmPage.search('Customer User');
    await expect(opsPage.locator('.customer-row').first()).toContainText(newPhone);
  });

  test('T1.4.4: Interaction History Timeline', async ({ opsPage }) => {
    const crmPage = new CRMPage(opsPage);
    await crmPage.selectCRMTab();
    await crmPage.search('Customer User');
    
    // View timeline
    await crmPage.selectCustomerTimeline('cust_id');
    await expect(crmPage.timeline).toBeVisible();
    await expect(crmPage.timeline).toContainText('Account registered');
  });

  test('T1.4.5: CRM KPI Analytics', async ({ opsPage }) => {
    const crmPage = new CRMPage(opsPage);
    await crmPage.selectCRMTab();
    
    await expect(crmPage.kpiTotalCustomers).toBeVisible();
    await expect(crmPage.kpiTotalCustomers).not.toHaveText('0');
    
    await expect(crmPage.kpiActiveJobs).toBeVisible();
    await expect(crmPage.kpiConversionRate).toBeVisible();
  });

});
