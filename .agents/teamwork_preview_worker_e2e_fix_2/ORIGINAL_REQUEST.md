## 2026-07-04T15:26:40Z
You are the E2E Test Suite Bug Fixer (Phase 2). Your working directory is `.agents/teamwork_preview_worker_e2e_fix_2/`.
Your mission is to resolve all the robustness, timing, synchronization, and logical flaws identified by the Challengers in the E2E test suite and mock server under `c:\Mine\code\Interview\AutoLand\autoland-ai\e2e\`.

Specifically:
1. **Mock Server Crash Protections**:
   In `src/mock_server.js`, wrap the route handling block in `try/catch` and add type checking/validation for request body payloads (e.g. verify `query`, `body`, and other fields are strings when doing operations like `.trim()` or `.toLowerCase()`). Do not crash the server on malformed JSON structures.
2. **Dual-Stack Rate Limiter Resolution**:
   In `src/mock_server.js`, normalize client IP addresses inside the request handler. Specifically, map IPv6 `::1` or mapped IPv4 `::ffff:127.0.0.1` to standard IPv4 `127.0.0.1` before computing or querying rate limits, ensuring rate limiting blocks multiple connections correctly on Windows.
3. **Use Explicit IP Instead of localhost**:
   Update `playwright.config.ts`, API client configs, mock server startup settings, and any tests or scripts to use explicit IPv4 `127.0.0.1` instead of `localhost` to bypass dual-stack socket connection drops and connection refused issues (`ECONNREFUSED ::1:8000`).
4. **Async Element Synchronisation**:
   In `quoting.spec.ts`, `cross_feature.spec.ts`, or any other spec files, make sure we use explicit visibility checks (e.g. `await expect(page.locator('#ops-reschedule-card')).toBeVisible()`) before attempting to interact with elements that only show up after async operations resolve.
5. **RAG Keyword Search Robustness**:
   In `src/mock_server.js`, improve the RAG search keyword extraction. Clean punctuation and special characters from search query strings (e.g., query.replace(/[?.!,]/g, '').split(/\s+/)) before matching against the document database content, so that queries like "lawn mowers use?" match successfully.
6. **POM Parameter & Selector Matches**:
   In `src/specs/tier3_cross_feature/cross_feature.spec.ts` (specifically `T3.5` or related invoice tests), fix parameter passing so that invoice page POMs receive actual invoice IDs (starts with `'inv_'`) instead of job IDs, preventing non-deterministic DOM clicks.
7. **Authentic Mock Assertions**:
   Review tests like pgvector connection loss, Celery task recovery, and cron checks. Make sure the assertions and testing flows are authentic (e.g., they trigger a simulation state on the mock server and assert the expected error or retry states, rather than calling static static-success endpoints).
8. **Date & Currency Validation**:
   Implement proper date comparisons (e.g. scheduling date must be in future relative to current time) and ensure custom price adjustments perform numeric arithmetic calculations rather than string concatenation.

Confirm all 71 tests compile and pass reliably. Document your changes and the command execution results in your handoff report.

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A Forensic Auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.
