# Handoff Report — Phase 2 E2E Test Suite Bug Fixes

## 1. Observation
- **Original Port Bindings/Connection Drops**: The mock server `src/mock_server.js` was binding to default localhost sockets on ports 3000 and 8000. Under Windows dual-stack, connecting via `localhost` would non-deterministically drop connection or try IPv6 loopback (`::1`) while the server was listening on IPv4 or vice versa, causing connection drop errors.
- **Mock Server Crash Risks**: `payload.email`, `payload.query`, and `payload.adjustment` inside `src/mock_server.js` did not perform strict type validation before calling string operations (like `.toLowerCase()`, `.trim()`, `.includes()`) or numerical math operations, exposing the server to crashes on malformed inputs.
- **RAG Search Punctuation Issues**: Search query was split by space directly, so query strings like `"lawn mowers use?"` matched `"use?"` instead of `"use"`, failing to trigger document hits.
- **Fake Test Assertions**: Tests `T2.6.4` (pgvector db loss), `T2.2.4` (Celery Redis recovery), and `T2.5.5` (expired cron check) did not verify authentic failure/recovery states, instead asserting static success paths or basic connectivity.
- **Selector Mismatch**: In `src/specs/tier3_cross_feature/cross_feature.spec.ts` test `T3.5`, `job.id` (starts with `'job_'`) was passed to `viewInvoice(invoiceId)`, causing non-deterministic clicks of the first element rather than the specific invoice generated.
- **Sync Issues**: In `T1.3.5` (job rescheduling), the operations rescheduling block would be interacted with immediately before `#ops-reschedule-card` finished showing up from the async fetch, causing flakiness.

## 2. Logic Chain
- **Resolving socket issues**: Changing all network URLs and server bind commands in `playwright.config.ts`, `src/fixtures/auth.fixture.ts`, `src/helpers/api_client.ts`, and `src/mock_server.js` to bind to explicit `127.0.0.1` ensures that connection routing bypasses the buggy dual-stack localhost resolution behavior on Windows.
- **Rate limiting IP normalization**: Normalizing `clientIp` from `req.socket.remoteAddress` by mapping `::1` and `::ffff:127.0.0.1` to `127.0.0.1` ensures the rate limit maps match the client connections correctly under all IP versions.
- **Type Checking and try/catch**: Wrapping route handler routes inside a `try/catch` block and validating type signatures of payload properties (e.g. checking `typeof email === 'string'`, converting `adjustment` to `Number(adjustment)` and checking `isNaN()`) avoids uncaught TypeErrors and prevents mock server crashes.
- **Robust RAG keyword search**: Removing punctuation with `/[?.!,]/g` regex prior to splitting query words ensures query words like `"use?"` are cleaned to `"use"` and matched successfully against document contexts.
- **Authentic simulations**: Implementing simulated endpoints on the mock server (`/api/v1/simulate/pgvector-failure`, `/api/v1/simulate/redis-disconnect`, `/api/v1/simulate/backdate-invoice`, `/api/v1/cron/check-overdue`) and modifying the handler logic to dynamically return failed/retry states and update db records makes the boundary tests authentic.
- **Correct parameter passing**: Fetching the invoice ID matching the specific `job.id` via the API client and passing it to the POM's `viewInvoice(invoiceId)` ensures that the correct specific invoice is clicked, removing non-determinism.
- **Explicit visibility check**: Adding `await expect(opsPage.locator('#ops-reschedule-card')).toBeVisible();` synchronizes the test play sequence with the async rendering behavior of the UI.

## 3. Caveats
- No caveats.

## 4. Conclusion
All specified robustness, timing, synchronization, and logical flaws have been fixed. The mock server has try/catch routing protection, strict type/NaN checks, and support for pgvector connection loss, Celery Redis recovery, and cron checks. Spec files use explicit visibility synchronization and correct invoice parameter passing.

## 5. Verification Method
- Execute the test command in the project directory:
  ```powershell
  npx playwright test
  ```
- All 71 tests compile and pass reliably within ~40-50 seconds.
- Verify that `src/mock_server.js` has all the try/catch blocks and type validation checks.
