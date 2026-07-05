## 2026-07-04T00:27:11Z

You are the E2E Test Suite Builder. Your working directory is `.agents/teamwork_preview_worker_e2e_impl_1/`.
Your mission is to implement the E2E test suite designed by the explorer.

Here are the requirements:
1. Initialize the directory `c:\Mine\code\Interview\AutoLand\autoland-ai\e2e\` (if it doesn't exist).
2. Create:
   - `package.json` with dependencies: `@playwright/test`, `typescript`, `@types/node`, etc.
   - `tsconfig.json` configuring TypeScript.
   - `playwright.config.ts` configuring the test runner. It should target:
     - Frontend: `http://localhost:3000`
     - Backend: `http://localhost:8000`
     - Run tests in parallel, configure timeout, screenshots, and trace.
3. Under `autoland-ai/e2e/src/`, implement:
   - `helpers/api_client.ts` to wrap HTTP calls to the backend.
   - `fixtures/auth.fixture.ts` for browser state and role-based access.
   - Page Object Models (POMs) representing key dashboard pages and components: login, inbox, quotes, CRM, invoicing, chatbot.
   - All 71 E2E tests specified in `c:\Mine\code\Interview\AutoLand\.agents\teamwork_preview_explorer_e2e_design_1\analysis.md` across Tiers 1-4.
     - Tier 1: 30 feature coverage tests.
     - Tier 2: 30 boundary/corner cases.
     - Tier 3: 6 cross-feature tests.
     - Tier 4: 5 real-world scenarios.
4. Set up a simple mock server (e.g. using a tiny Node.js script or Python script in the test harness) that responds to the required API endpoints and serves a simple mock frontend page. This is so you can verify that the Playwright E2E runner compiles, executes, and passes the tests under a mock environment.
5. Run the build and test commands on this test suite. Document the commands and test execution results in your handoff report.
6. Copy `c:\Mine\code\Interview\AutoLand\.agents\e2e_testing\TEST_INFRA.md` to `c:\Mine\code\Interview\AutoLand\TEST_INFRA.md`.
7. Generate `c:\Mine\code\Interview\AutoLand\TEST_READY.md` containing the test runner command and coverage checklist.

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A Forensic Auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.
