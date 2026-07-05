import { test, expect } from '../../fixtures/auth.fixture';
import { LoginPage } from '../../pom/login.pom';
import { PromptsPage } from '../../pom/prompts.pom';
import { ApiClient } from '../../helpers/api_client';

test.describe('Tier 1: Authentication & RBAC', () => {

  test('T1.1.1: Customer Registration & Login Flow', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.navigate();
    
    // Register
    const email = `new_customer_${Date.now()}@example.com`;
    await loginPage.register('New Cust', email, 'password123');
    
    // Verify redirects to dashboard
    await expect(page).toHaveURL(/.*dashboard.*/);
    
    // Log out and log back in
    await page.click('button:has-text("Log Out")');
    await expect(page).toHaveURL(/.*login.*/);
    
    await loginPage.login(email, 'password123');
    await expect(page).toHaveURL(/.*dashboard.*/);
  });

  test('T1.1.2: Operations Login & Panel Access', async ({ opsPage, page }) => {
    // opsPage is pre-authenticated as Operations role
    await expect(opsPage.locator('#tab-inbox')).toBeVisible();
    await expect(opsPage.locator('#tab-crm')).toBeVisible();
    await expect(opsPage.locator('#tab-prompts')).not.toBeVisible();
  });

  test('T1.1.3: Admin Login & Panel Access', async ({ adminPage, page }) => {
    // adminPage is pre-authenticated as Admin role
    const promptsPage = new PromptsPage(adminPage);
    await promptsPage.selectPromptsTab();
    await expect(promptsPage.promptSelect).toBeVisible();
  });

  test('T1.1.4: RBAC Endpoint Enforcement', async ({ request }) => {
    const apiClient = new ApiClient(request);
    
    // Log in as Customer
    const tokenRes = await apiClient.login({ email: 'customer@autoland.ai', password: 'password123' });
    const tokenData = await tokenRes.json();
    const token = tokenData.access_token;
    
    // Try to access Admin Prompts endpoint
    const promptsRes = await apiClient.getPrompts(token);
    expect(promptsRes.status()).toBe(403);
  });

  test('T1.1.5: Token Expiration and Missing Auth Headers', async ({ request }) => {
    const apiClient = new ApiClient(request);
    
    // 1. Missing Token
    const resNoToken = await apiClient.getMe('');
    expect(resNoToken.status()).toBe(401);
    
    // 2. Tampered Token
    const resTampered = await apiClient.getMe('tampered_token_sig');
    expect(resTampered.status()).toBe(401);
  });

});
