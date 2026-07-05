## 2026-07-03T16:25:48Z

You are the E2E Test Explorer. Your working directory is `.agents/teamwork_preview_explorer_e2e_design_1/`.
Your task is to analyze the user request in `c:\Mine\code\Interview\AutoLand\.agents\ORIGINAL_REQUEST.md` and the architecture plan in `c:\Mine\code\Interview\AutoLand\.agents\orchestrator\plan.md`.

Please perform the following:
1. Define a list of N key features (we suggest 6 features) of the AutoLand AI platform that cover all user requirements.
2. For each feature, design:
   - 5 Tier 1: Feature Coverage test cases (happy path, self-contained, simple validation).
   - 5 Tier 2: Boundary & Corner Cases (empty values, extremes, invalid inputs, error handling).
3. Design:
   - N Tier 3: Cross-Feature Combinations (interactions between features, e.g., auth + AI agent, AI agent + celery worker, API + database, etc.).
   - 5 Tier 4: Real-World Application Scenarios (representing actual customer/ops user journeys, e.g., customer emails in, system extracts intent, quotes, schedules, generates invoice, sends update).
4. Propose the E2E test runner framework, the directory structure for E2E tests, and the exact commands to execute them.
   Note: The implementation is FastAPI/Next.js/Postgres/Redis/Celery. The E2E tests should run from outside (opaque-box), exercising the API endpoints and the frontend flow (using playwright/puppeteer or HTTP requests).
5. Document all of this in detail in `c:\Mine\code\Interview\AutoLand\.agents\teamwork_preview_explorer_e2e_design_1\analysis.md` and write a handoff report in `c:\Mine\code\Interview\AutoLand\.agents\teamwork_preview_explorer_e2e_design_1\handoff.md`.

Verify that your design has at least 5 * N (Tier 1) + 5 * N (Tier 2) + N (Tier 3) + max(5, N/2) (Tier 4) test cases. If N = 6, that's 71 test cases in total.
