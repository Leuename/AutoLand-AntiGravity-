import { test, expect } from '../../fixtures/auth.fixture';
import { QuotesPage } from '../../pom/quotes.pom';
import { ApiClient } from '../../helpers/api_client';

test.describe('Tier 1: AI-Powered Quoting & Booking', () => {

  test('T1.3.1: Automated Cost Estimation via Quote Agent', async ({ customerPage }) => {
    const quotesPage = new QuotesPage(customerPage);
    await quotesPage.selectQuotesTab();
    await quotesPage.requestQuote('5000', 'Bermuda');
    
    await expect(quotesPage.calculatedPrice).toBeVisible();
    await expect(quotesPage.calculatedPrice).toHaveText('$150.00');
    await expect(quotesPage.quoteStatus).toHaveText('PENDING');
  });

  test('T1.3.2: Quote Acceptance Flow', async ({ customerPage }) => {
    const quotesPage = new QuotesPage(customerPage);
    await quotesPage.selectQuotesTab();
    await quotesPage.requestQuote('5000', 'Bermuda');
    await quotesPage.acceptQuote();
    
    await expect(quotesPage.quoteStatus).toHaveText('ACCEPTED');
    await expect(quotesPage.slotSelect).toBeVisible();
  });

  test('T1.3.3: Scheduling Agent Availability Query', async ({ customerPage }) => {
    const quotesPage = new QuotesPage(customerPage);
    await quotesPage.selectQuotesTab();
    await quotesPage.requestQuote('3000', 'St. Augustine');
    await quotesPage.acceptQuote();
    
    // Check options list has available slots populated
    await expect(quotesPage.slotSelect.locator('option')).toHaveCount(9); // 1 placeholder + 8 slots
  });

  test('T1.3.4: Job Booking Confirmation', async ({ customerPage }) => {
    const quotesPage = new QuotesPage(customerPage);
    await quotesPage.selectQuotesTab();
    await quotesPage.requestQuote('3000', 'Bermuda');
    await quotesPage.acceptQuote();
    
    // Book slot
    await quotesPage.bookSlot('2026-07-10T10:00:00Z');
    await expect(quotesPage.jobStatus).toContainText('SCHEDULED');
  });

  test('T1.3.5: Job Rescheduling by Operations', async ({ opsPage, customerPage }) => {
    // 1. Customer books job
    const quotesPageCust = new QuotesPage(customerPage);
    await quotesPageCust.selectQuotesTab();
    await quotesPageCust.requestQuote('2000', 'Bermuda');
    await quotesPageCust.acceptQuote();
    await quotesPageCust.bookSlot('2026-07-11T14:00:00Z');
    
    // 2. Ops logs in and views quotes/booking tab to reschedule the last booked job
    const quotesPageOps = new QuotesPage(opsPage);
    await quotesPageOps.selectQuotesTab();
    
    // Explicit visibility check
    await expect(opsPage.locator('#ops-reschedule-card')).toBeVisible();
    
    // Reschedule
    await quotesPageOps.rescheduleJob('2026-07-12T10:00:00Z');
    await expect(quotesPageOps.jobStatus).toContainText('Rescheduled Successfully');
  });

});
