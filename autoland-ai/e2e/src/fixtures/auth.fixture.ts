import { test as base, Page } from '@playwright/test';

interface MyFixtures {
  autoReset: void;
  adminPage: Page;
  opsPage: Page;
  customerPage: Page;
}

export const test = base.extend<MyFixtures>({
  autoReset: [async ({ request }, use) => {
    for (let i = 0; i < 5; i++) {
      try {
        const res = await request.post('http://127.0.0.1:8000/api/v1/reset');
        if (res.ok()) break;
      } catch (e) {
        if (i === 4) throw e;
        await new Promise(r => setTimeout(r, 200));
      }
    }
    await use();
  }, { auto: true }],

  adminPage: async ({ browser }, use) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto('/login');
    await page.fill('#email', 'admin@autoland.ai');
    await page.fill('#password', 'password123');
    await page.click('#login-btn');
    await page.waitForURL('**/dashboard**');
    await use(page);
    await context.close();
  },
  opsPage: async ({ browser }, use) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto('/login');
    await page.fill('#email', 'ops@autoland.ai');
    await page.fill('#password', 'password123');
    await page.click('#login-btn');
    await page.waitForURL('**/dashboard**');
    await use(page);
    await context.close();
  },
  customerPage: async ({ browser }, use) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto('/login');
    await page.fill('#email', 'customer@autoland.ai');
    await page.fill('#password', 'password123');
    await page.click('#login-btn');
    await page.waitForURL('**/dashboard**');
    await use(page);
    await context.close();
  },
});

export { expect } from '@playwright/test';
