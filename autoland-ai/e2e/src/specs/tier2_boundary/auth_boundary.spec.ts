import { test, expect } from '../../fixtures/auth.fixture';
import { LoginPage } from '../../pom/login.pom';
import { ApiClient } from '../../helpers/api_client';

test.describe('Tier 2: Authentication & RBAC Boundary Cases', () => {

  test('T2.1.1: Missing Login Credentials', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.navigate();
    
    // Attempt empty fields login
    await loginPage.login('', '');
    
    // Check error message is shown
    await expect(loginPage.errorMessage).toBeVisible();
    await expect(loginPage.errorMessage).toContainText('Missing credentials');
  });

  test('T2.1.2: SQL Injection Attempt in Auth Fields', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.navigate();
    
    // Attempt SQL injection input
    await loginPage.login("admin' OR '1'='1", "password123");
    
    await expect(loginPage.errorMessage).toBeVisible();
    await expect(loginPage.errorMessage).toContainText('Invalid credentials');
  });

  test('T2.1.3: Redis Rate Limiting Trigger', async ({ request }) => {
    const apiClient = new ApiClient(request);
    
    // Fire 61 login attempts in rapid succession
    let lastResStatus = 0;
    for (let i = 0; i < 62; i++) {
      const res = await apiClient.login({ email: `test_${i}@example.com`, password: 'password123' });
      lastResStatus = res.status();
      if (lastResStatus === 429) break;
    }
    
    expect(lastResStatus).toBe(429);
  });

  test('T2.1.4: JWT Signature Modification (Tampering)', async ({ request }) => {
    const apiClient = new ApiClient(request);
    
    // Present a tampered token to secure endpoint
    const res = await apiClient.getMe('tampered_token_sig_value');
    expect(res.status()).toBe(401);
  });

  test('T2.1.5: Cross-Tenant Customer Data Isolation (Horizontal Escalation)', async ({ request }) => {
    const apiClient = new ApiClient(request);
    
    // Log in as Customer A (cust_id)
    const tokenRes = await apiClient.login({ email: 'customer@autoland.ai', password: 'password123' });
    const token = (await tokenRes.json()).access_token;
    
    // Attempt to access Customer B details (cust_2)
    const res = await apiClient.getCustomer('cust_2', token);
    expect(res.status()).toBe(403);
  });

});
