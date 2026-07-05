import { test, expect } from '../../fixtures/auth.fixture';
import { CRMPage } from '../../pom/crm.pom';
import { ApiClient } from '../../helpers/api_client';

test.describe('Tier 2: CRM Boundary Cases', () => {

  test('T2.4.1: Out-of-Bounds Pagination', async ({ request }) => {
    const apiClient = new ApiClient(request);
    const tokenRes = await apiClient.login({ email: 'ops@autoland.ai', password: 'password123' });
    const token = (await tokenRes.json()).access_token;
    
    // Page 999999
    const res = await apiClient.getCustomers(999999, 50, '', token);
    expect(res.status()).toBe(200);
    const data = await res.json();
    expect(data.items).toEqual([]);
    expect(data.total).toBeGreaterThan(0);
  });

  test('T2.4.2: SQL Wildcard Character Searching', async ({ opsPage }) => {
    const crmPage = new CRMPage(opsPage);
    await crmPage.selectCRMTab();
    
    // Attempt SQL injection query search
    await crmPage.search('%; DROP TABLE customers;--');
    await expect(crmPage.customerRows).toHaveCount(0);
    
    // Verify total records still exist and page total is normal
    await crmPage.search('');
    await expect(crmPage.totalCount).not.toHaveText('0');
  });

  test('T2.4.3: Customer Profile Email Collision', async ({ request }) => {
    const apiClient = new ApiClient(request);
    const tokenRes = await apiClient.login({ email: 'ops@autoland.ai', password: 'password123' });
    const token = (await tokenRes.json()).access_token;
    
    // Attempt to update Customer A profile email to Admin's email (admin@autoland.ai) -> 409 Conflict
    const res = await apiClient.updateCustomer('cust_id', { email: 'admin@autoland.ai' }, token);
    expect(res.status()).toBe(409);
  });

  test('T2.4.4: Requesting Non-Existent Customer ID', async ({ request }) => {
    const apiClient = new ApiClient(request);
    const tokenRes = await apiClient.login({ email: 'ops@autoland.ai', password: 'password123' });
    const token = (await tokenRes.json()).access_token;
    
    const res = await apiClient.getCustomer('99999999', token);
    expect(res.status()).toBe(404);
  });

  test('T2.4.5: Deleting Customer with Active Jobs', async ({ request }) => {
    const apiClient = new ApiClient(request);
    const tokenResCust = await apiClient.login({ email: 'customer@autoland.ai', password: 'password123' });
    const tokenCust = (await tokenResCust.json()).access_token;
    
    // Create quote and book job for customer
    const qRes = await apiClient.calculateQuote({ yardSize: 1000, turfType: 'Bermuda' });
    const quote = await qRes.json();
    await apiClient.acceptQuote(quote.id, tokenCust);
    await apiClient.bookJob({ quoteId: quote.id, slot: '2026-07-12T14:00:00Z' }, tokenCust);
    
    // Login as Ops
    const tokenResOps = await apiClient.login({ email: 'ops@autoland.ai', password: 'password123' });
    const tokenOps = (await tokenResOps.json()).access_token;
    
    // Try to delete Customer -> 400 Bad Request due to active scheduled job
    const res = await apiClient.deleteCustomer('cust_id', tokenOps);
    expect(res.status()).toBe(400);
  });

});
