import { test, expect } from '../../fixtures/auth.fixture';
import { QuotesPage } from '../../pom/quotes.pom';
import { ApiClient } from '../../helpers/api_client';

test.describe('Tier 2: Quoting & Booking Boundary Cases', () => {

  test('T2.3.1: Negative Lawn Dimension Input', async ({ request }) => {
    const apiClient = new ApiClient(request);
    
    // Call quote calculator with negative values
    const res = await apiClient.calculateQuote({ yardSize: -50, turfType: 'Bermuda' });
    expect(res.status()).toBe(422);
  });

  test('T2.3.2: Extremely Large Dimension (Out of Bounds)', async ({ customerPage }) => {
    const quotesPage = new QuotesPage(customerPage);
    await quotesPage.selectQuotesTab();
    
    // Request quote for massive yard size
    await quotesPage.requestQuote('2000000', 'Bermuda');
    
    await expect(quotesPage.quoteStatus).toHaveText('MANUAL_REVIEW');
    await expect(quotesPage.calculatedPrice).toHaveText('$0.00');
  });

  test('T2.3.3: Booking Scheduling in the Past', async ({ customerPage, request }) => {
    const quotesPage = new QuotesPage(customerPage);
    await quotesPage.selectQuotesTab();
    await quotesPage.requestQuote('5000', 'Bermuda');
    await quotesPage.acceptQuote();
    
    // Request scheduling via ApiClient for a slot in the past
    const apiClient = new ApiClient(request);
    const tokenRes = await apiClient.login({ email: 'customer@autoland.ai', password: 'password123' });
    const token = (await tokenRes.json()).access_token;
    
    // Yesterdays slot
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    yesterday.setUTCHours(10);
    const slot = yesterday.toISOString();
    
    const quotesRes = await apiClient.getQuotes(token);
    const quotes = await quotesRes.json();
    const quoteId = quotes[0]?.id || 'q_placeholder';
    const res = await apiClient.bookJob({ quoteId, slot }, token);
    expect(res.status()).toBe(400);
  });

  test('T2.3.4: Overlapping Schedule Conflict', async ({ customerPage, request }) => {
    const apiClient = new ApiClient(request);
    const tokenRes = await apiClient.login({ email: 'customer@autoland.ai', password: 'password123' });
    const token = (await tokenRes.json()).access_token;
    
    // Calculate and accept quote
    const qRes = await apiClient.calculateQuote({ yardSize: 1000, turfType: 'Bermuda' });
    const quote = await qRes.json();
    await apiClient.acceptQuote(quote.id, token);
    
    // Calculate and accept a second quote
    const q2Res = await apiClient.calculateQuote({ yardSize: 1200, turfType: 'Bermuda' });
    const quote2 = await q2Res.json();
    await apiClient.acceptQuote(quote2.id, token);

    const slot = '2026-07-10T10:00:00Z';
    
    // Book first job
    const res1 = await apiClient.bookJob({ quoteId: quote.id, slot }, token);
    expect(res1.status()).toBe(200);
    
    // Attempt to book second job with same slot -> 409 conflict
    const res2 = await apiClient.bookJob({ quoteId: quote2.id, slot }, token);
    expect(res2.status()).toBe(409);
  });

  test('T2.3.5: Non-Operational Hours Scheduling', async ({ customerPage, request }) => {
    const apiClient = new ApiClient(request);
    const tokenRes = await apiClient.login({ email: 'customer@autoland.ai', password: 'password123' });
    const token = (await tokenRes.json()).access_token;
    
    const qRes = await apiClient.calculateQuote({ yardSize: 1000, turfType: 'Bermuda' });
    const quote = await qRes.json();
    await apiClient.acceptQuote(quote.id, token);
    
    // Try booking at 2 AM
    const slot = '2026-07-10T02:00:00Z';
    const res = await apiClient.bookJob({ quoteId: quote.id, slot }, token);
    expect(res.status()).toBe(400);
  });

});
