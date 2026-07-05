# E2E Test Suite Review Report

## Review Summary

**Verdict**: REQUEST_CHANGES

The E2E test suite contains a highly complete, requirement-aligned inventory of 71 tests across 4 tiers covering 6 key features. When run in a completely clean environment, all 71 tests execute and pass successfully. However, we request changes due to major issues with TypeScript compilation failure and test environment configuration conflicts.

---

## Findings

### [Major] Finding 1: TypeScript Compilation Fails

- **What**: The TypeScript compiler check (`npx tsc --noEmit`) fails with exit code 1 and outputs 40 compiler errors.
- **Where**: `src/fixtures/auth.fixture.ts`, and multiple `.spec.ts` files across all spec tiers.
- **Why**: 
  1. In `src/fixtures/auth.fixture.ts`, custom fixtures (`adminPage`, `opsPage`, `customerPage`) are declared inside `base.extend` without defining their type parameters. As a result, the extended `test` object lacks these property definitions in its signature, causing compiler errors like `Property 'customerPage' does not exist on type...` in any test files where they are destructured.
  2. Several files (e.g. `src/specs/tier2_boundary/inbox_boundary.spec.ts:78`, `src/specs/tier3_cross_feature/cross_feature.spec.ts:65`) have lambda search operations (e.g., `.find(m => ...)` or `.find(j => ...)`) where parameters implicitly have the `any` type, violating the `strict` compiler options set in `tsconfig.json`.
- **Suggestion**: 
  - Define a fixture interface type in `src/fixtures/auth.fixture.ts` and pass it to `base.extend`:
    ```typescript
    import { test as base, Page } from '@playwright/test';
    interface MyFixtures {
      autoReset: void;
      adminPage: Page;
      opsPage: Page;
      customerPage: Page;
    }
    export const test = base.extend<MyFixtures>({ ... });
    ```
  - Type the parameter in lambda expressions or define types for items in mock client responses.

### [Major] Finding 2: Port Collision / Test Environment Hijack by Active Containers

- **What**: Widespread E2E test timeouts (exceeding 10s) and ECONNREFUSED/socket hang ups occur when Docker compose containers are running.
- **Where**: `playwright.config.ts`, `src/mock_server.js`
- **Why**: The real application containers bind to ports 3000 and 8000. In `playwright.config.ts`, `reuseExistingServer` is set to `!process.env.CI` (true on local dev). When tests are started, Playwright sees port 3000 is occupied, skips starting `src/mock_server.js`, and reuses the active application servers instead. Because the real backend container lacks the `/api/v1/reset` endpoint and custom E2E mock simulation states, the tests experience major failures.
- **Suggestion**: Document clearly in `TEST_READY.md` and `TEST_INFRA.md` that all Docker Compose containers MUST be stopped (`docker compose down`) prior to executing E2E tests, or configure a script command that automatically runs `docker compose down` or runs mock server on non-conflicting ports.

---

## Verified Claims

- **71 test cases across 4 tiers** → verified via directory structure and spec analysis → **PASS**
  - Tier 1: 30 Happy path tests (5 per feature) - PASS
  - Tier 2: 30 Boundary/corner tests (5 per feature) - PASS
  - Tier 3: 6 Cross-feature integration tests - PASS
  - Tier 4: 5 Real-world journey scenarios - PASS
- **E2E test suite execution results** → verified by running `npx playwright test` (after stopping conflicting docker containers) → **PASS** (71 passed in 57.0s)

---

## Coverage Gaps

- **Celery Task / Redis worker queue failure testing** — risk level: low — recommendation: accept risk. (The mock server simulates low confidence and queue task statuses in-memory, which is appropriate for requirement-driven E2E tests).

---

## Unverified Items

- None. All E2E spec files, mock server behaviors, and page objects were successfully verified and tested.
