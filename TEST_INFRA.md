# E2E Test Infra: AutoLand AI

## ⚠️ Environment & Setup Prerequisites

To prevent test execution failures, ensure the environment is configured correctly:
- **Port Collisions**: Ensure ports **3000** and **8000** are free. The E2E tests run their own mock servers on these ports.
- **Docker Compose Warning**: If you have any production docker containers running, you **MUST** shut them down before running Playwright tests:
  ```bash
  docker compose down
  ```
  Otherwise, Playwright may interact with the production container instance which lacks the necessary test/mock helper endpoints (such as `/api/v1/reset`), causing test failures.

## Test Philosophy
- Opaque-box, requirement-driven. No dependency on implementation design.
- Methodology: Category-Partition + BVA + Pairwise + Workload Testing.

## Feature Inventory
| # | Feature | Source (requirement) | Tier 1 | Tier 2 | Tier 3 |
|---|---------|---------------------|:------:|:------:|:------:|
| 1 | User Authentication & RBAC | ORIGINAL_REQUEST §R1 | 5 | 5 | ✓ |
| 2 | Customer Inbox & AI Message Processing | ORIGINAL_REQUEST §R2 | 5 | 5 | ✓ |
| 3 | AI-Powered Landscape Quoting & Booking | ORIGINAL_REQUEST §R2 | 5 | 5 | ✓ |
| 4 | Operations CRM & Customer Management | ORIGINAL_REQUEST §R2, §R3 | 5 | 5 | ✓ |
| 5 | AI Invoicing & Billing Lifecycle | ORIGINAL_REQUEST §R2 | 5 | 5 | ✓ |
| 6 | RAG-Powered Chatbot & Knowledge Base | ORIGINAL_REQUEST §R2 | 5 | 5 | ✓ |

## Test Architecture
- **Test Runner**: Playwright with TypeScript.
- **Location**: `autoland-ai/e2e/`
- **Configuration**: `playwright.config.ts` runs tests against frontend (`http://localhost:3000`) and backend (`http://localhost:8000`).
- **Directory Layout**:
  - `src/specs/tier1_coverage/`: 30 happy-path tests (5 per feature).
  - `src/specs/tier2_boundary/`: 30 boundary and error-handling tests (5 per feature).
  - `src/specs/tier3_cross_feature/`: 6 cross-feature interaction tests.
  - `src/specs/tier4_scenarios/`: 5 real-world customer/ops end-to-end journeys.

## Real-World Application Scenarios (Tier 4)
| # | Scenario | Features Exercised | Complexity |
|---|----------|--------------------|------------|
| 1 | Standard Customer Journey | F1, F2, F3, F4 | High |
| 2 | Urgent Customer Escalation | F1, F2, F4 | High |
| 3 | Automated Monthly Billing | F1, F3, F5 | High |
| 4 | Support Chatbot to Booking | F1, F3, F6 | High |
| 5 | Prompt Upgrade Self-Correction | F1, F4 | High |

## Coverage Thresholds
- Tier 1: 30 test cases (5 per feature)
- Tier 2: 30 test cases (5 per feature)
- Tier 3: 6 pairwise interaction test cases
- Tier 4: 5 realistic application scenarios
- **Total test cases**: 71
