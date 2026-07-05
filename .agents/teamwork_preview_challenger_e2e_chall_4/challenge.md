## Challenge Summary

**Overall risk assessment**: HIGH

The E2E test suite has several critical structural flaws, fake assertions (mock bypasses), and vulnerabilities. The mock server behaves as a naive facade that accepts fake tokens, allows type-coercion bugs, and lacks basic input validation. While the test suite passes under clean, isolated runs, sequential runs suffer from port conflicts and DNS resolution timeouts, and the tests themselves fail to simulate the complex scenarios (such as database connection loss and Celery recovery) they claim to verify.

---

## Challenges

### [High] Challenge 1: Fake Assertions and Mock Bypasses (Facade Verification)

- **Assumption challenged**: The test suite validates real RAG database connection loss, Celery task recovery, and cron check transitions.
- **Attack scenario**: 
  - In `T2.6.4 (pgvector Database Connection Loss)`, the test simply asks the chatbot a normal query `'What fertilizer do you use?'` and checks if the answer contains `'organic'`. No database disconnect is simulated, and pgvector is not even utilized.
  - In `T2.2.4 (Celery Task Recovery on Redis Disconnect)`, the test only hits the webhook and checks if it returns 202. There is no Redis disconnect or queuing recovery happening.
  - In `T2.5.5 (Expired / Overdue Cron Check)`, the test only fetches the list of invoices and checks for 200 OK.
- **Blast radius**: Developers will believe these robust error-recovery paths are fully tested and working, while in reality, the tests only verify static, successful HTTP paths. If a real connection loss or Redis disconnect occurs in production, it will fail silently.
- **Mitigation**: Implement actual failure injection in the mock server (e.g. via query parameters or custom headers like `X-Simulate-Db-Failure`) and ensure the test suite triggers these failures and asserts the correct UI recovery states.

### [Medium] Challenge 2: Page Object Model (POM) Design Flaw (First Selector Fallback)

- **Assumption challenged**: The page object `InvoicingPage` views the specific invoice associated with the completed job.
- **Attack scenario**:
  - In `T1.5.4` and `T1.5.5`, the test calls `viewInvoice(invoicingPage.page.url().includes('ops') ? 'ops' : '')`. Since the URL is `/dashboard` (which lacks `ops` or `customer`), it passes `''` (empty string).
  - In `T3.5`, the test calls `viewInvoice(job.id)`. Since `job.id` starts with `job_` (not `inv_`), it also fails the `startsWith('inv_')` check.
  - In both cases, the POM falls back to `await this.page.locator('.view-invoice-btn').first().click();`. If multiple invoices exist (due to state leakage or parallel runs), the test clicks the wrong invoice and verifies incorrect details, leading to flaky test failures.
- **Blast radius**: High flakiness in sequential runs. The tests assert on incorrect page elements, causing false failures or false positives.
- **Mitigation**: Update the POM to extract the actual invoice ID from the API responses or match the UI element using the specific text/attribute of the job ID.

### [Medium] Challenge 3: Type Coercion and Invalid Input Vulnerabilities in Mock Server

- **Assumption challenged**: The mock server behaves robustly and handles unexpected inputs gracefully.
- **Attack scenario**:
  - **Manual Adjustment String Concatenation**: In `/api/v1/invoices/:id` (PUT), sending a string like `"10"` as adjustment results in string concatenation (`invoice.subtotal += "10"` -> `"4510"`), leading to corrupted calculations (`"4510372.075"` grand total).
  - **Invalid Date Scheduling**: In `/api/v1/scheduling/book` (POST), sending `"invalid-date"` as the slot date creates an `Invalid Date` object. Comparisons like `slotDate < new Date()` return `false`, bypassing the operational hours check, and saving `"invalid-date"` as the job's slot.
  - **NaN Quote Calculations**: In `/api/v1/quotes/calculate` (POST), sending `"abc"` as `yardSize` results in a price of `NaN`, which serializes to `{"price":null}` in JSON, crashing client-side expectations.
- **Blast radius**: The mock server crashes or returns corrupted state (like `NaN` or concatenated strings) when hit with unexpected inputs, leading to UI/E2E test failures.
- **Mitigation**: Use strict input validation and parsing (e.g. `parseFloat(adjustment)`, checking `isNaN(slotDate.getTime())`, validating numbers) in the mock server.

### [Medium] Challenge 4: Forged Auth Token Security Bypass

- **Assumption challenged**: The mock server verifies authentic user sessions and RBAC enforcement.
- **Attack scenario**:
  - The token is verified naively in `verifyToken`:
    ```javascript
    const parts = token.split('_');
    const role = parts[1];
    const userId = parts.slice(2).join('_');
    const user = db.users.find(u => u.id === userId && u.role === role);
    ```
  - There is no signature verification or cryptography. Anyone can bypass security completely and log in as admin by forging a header: `Authorization: Bearer token_admin_admin_id`. The only "tampering" check is:
    ```javascript
    if (token.startsWith('tampered_')) { ... }
    ```
- **Blast radius**: The security tests (`T2.1.4: JWT Signature Modification (Tampering)`) pass because they hardcode a token starting with `'tampered_'`, but fail to detect actual token forgery.
- **Mitigation**: Implement a lightweight JWT signing/verification library (or a mock HMAC check) in the mock server.

### [Low] Challenge 5: DNS Resolution Timeout instability (Localhost vs 127.0.0.1)

- **Assumption challenged**: Loopback connections using `localhost` are completely stable.
- **Attack scenario**: Under heavy sequential load on Windows, `localhost` resolution is unstable and resolves to `::1` (IPv6), leading to `ECONNREFUSED ::1:8000` errors and test timeouts (especially given the tight 10s timeout limit).
- **Blast radius**: Flaky test runs and test timeouts.
- **Mitigation**: Change all URLs in configs, specs, and SPA scripts from `localhost` to `127.0.0.1`, and increase the test timeout in `playwright.config.ts` to `30000` ms.

---

## Stress Test Results

- **Injecting `NaN` yard size to Quote Calculator** → Returns `{"price":null}` instead of throwing 422 → **FAIL**
- **Injecting `"invalid-date"` slot to Booking** → Books job with slot `"invalid-date"` instead of throwing 400 → **FAIL**
- **Injecting `"10"` string as Invoice Adjustment** → Concatenates string and corrupts total to `"4510372.075"` → **FAIL**
- **Forging Token `token_admin_admin_id`** → Grants full Admin privileges without password or signing → **FAIL**
- **Simulating Redis Disconnect during Webhook** → Instantly returns 202 without actual disconnect/retry verification → **FAIL**

---

## Unchallenged Areas

- **Frontend Build Pipeline** — Out of scope; focused entirely on the E2E Playwright test suite and mock server.
- **Production database integrations** — The production database (PostgreSQL/pgvector) is mocked out in the test environment, so its real performance and connection recovery under load could not be challenged.
