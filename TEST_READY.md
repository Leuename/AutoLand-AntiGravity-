# AutoLand AI - E2E Testing Ready

The E2E test suite has been successfully implemented and is ready for execution.

## ⚠️ IMPORTANT: Environment Prerequisites & Warnings

To ensure the E2E tests run and pass successfully, please adhere to the following environment requirements:

1. **Port Collisions**: The E2E test suite starts a mock server that binds to ports **3000** (frontend) and **8000** (backend API). Please ensure that no other processes are listening on these ports.
2. **Stop Production Docker Containers**: You must stop any running production docker containers before running the E2E tests. Run the following command from the project root:
   ```bash
   docker compose down
   ```
   *Why?* If the production Docker containers are left running, Playwright will attempt to reuse/communicate with the running production application instead of the E2E mock server. The production application lacks the critical E2E mock reset endpoints (like `/api/v1/reset`), which will cause tests to fail.

## Test Runner Commands

Run the following commands inside `autoland-ai/e2e`:

- **Install dependencies**:
  ```bash
  cd c:\Mine\code\Interview\AutoLand\autoland-ai\e2e
  npm install
  ```

- **Run all 71 E2E tests**:
  ```bash
  npx playwright test
  ```

- **Run Tier 1 (Feature Coverage) only**:
  ```bash
  npx playwright test src/specs/tier1_coverage
  ```

- **Run Tier 2 (Boundary Cases) only**:
  ```bash
  npx playwright test src/specs/tier2_boundary
  ```

- **Run Tier 3 (Cross-Feature Combinations) only**:
  ```bash
  npx playwright test src/specs/tier3_cross_feature
  ```

- **Run Tier 4 (Real-World Journeys) only**:
  ```bash
  npx playwright test src/specs/tier4_scenarios
  ```

- **Run in UI / Debug Mode**:
  ```bash
  npx playwright test --ui
  ```

## E2E Test Suite Structure

```
c:\Mine\code\Interview\AutoLand\autoland-ai\e2e\
├── playwright.config.ts           # Playwright configuration
├── tsconfig.json                  # TypeScript compilation options
├── package.json                   # Dependencies & test scripts
└── src/
    ├── mock_server.js             # Dual-port mock frontend and backend REST server
    ├── helpers/
    │   └── api_client.ts          # Backend API wrapper
    ├── fixtures/
    │   └── auth.fixture.ts        # RBAC authenticated page fixtures
    ├── pom/
    │   ├── login.pom.ts           # Page Object Model: Login
    │   ├── inbox.pom.ts           # Page Object Model: Inbox
    │   ├── quotes.pom.ts          # Page Object Model: Quotes & Booking
    │   ├── crm.pom.ts             # Page Object Model: CRM
    │   ├── invoicing.pom.ts       # Page Object Model: Invoicing
    │   ├── chatbot.pom.ts         # Page Object Model: Chatbot
    │   └── prompts.pom.ts         # Page Object Model: Prompts Admin
    └── specs/
        ├── tier1_coverage/        # 30 happy-path tests (5 per feature)
        ├── tier2_boundary/        # 30 boundary cases (5 per feature)
        ├── tier3_cross_feature/   # 6 integration tests
        └── tier4_scenarios/       # 5 real-world journeys
```

## Coverage Checklist

### Tier 1: Feature Coverage (30 Cases)
- [x] T1.1.1: Customer Registration & Login Flow
- [x] T1.1.2: Operations Login & Panel Access
- [x] T1.1.3: Admin Login & Panel Access
- [x] T1.1.4: RBAC Endpoint Enforcement
- [x] T1.1.5: Token Expiration and Missing Auth Headers
- [x] T1.2.1: Inbound Email Webhook Ingestion
- [x] T1.2.2: Intent Agent Classification
- [x] T1.2.3: Sentiment Agent Classification
- [x] T1.2.4: Email Agent Response Generation
- [x] T1.2.5: Escalation Agent Triggering
- [x] T1.3.1: Automated Cost Estimation via Quote Agent
- [x] T1.3.2: Quote Acceptance Flow
- [x] T1.3.3: Scheduling Agent Availability Query
- [x] T1.3.4: Job Booking Confirmation
- [x] T1.3.5: Job Rescheduling by Operations
- [x] T1.4.1: Paginated Customer List API
- [x] T1.4.2: Customer Searching and Filtering
- [x] T1.4.3: Customer Profile Updates
- [x] T1.4.4: Interaction History Timeline
- [x] T1.4.5: CRM KPI Analytics
- [x] T1.5.1: Job Completion Trigger
- [x] T1.5.2: Invoice Agent Itemization
- [x] T1.5.3: Tax and Grand Total Calculations
- [x] T1.5.4: PDF Generation and Storage
- [x] T1.5.5: Payment Status Transition
- [x] T1.6.1: Document Embedding Ingestion
- [x] T1.6.2: RAG Simple Support Question
- [x] T1.6.3: Chat History Persistence
- [x] T1.6.4: Citation and Source Validation
- [x] T1.6.5: Chatbot UI Interaction

### Tier 2: Boundary & Corner Cases (30 Cases)
- [x] T2.1.1: Missing Login Credentials
- [x] T2.1.2: SQL Injection Attempt in Auth Fields
- [x] T2.1.3: Redis Rate Limiting Trigger
- [x] T2.1.4: JWT Signature Modification (Tampering)
- [x] T2.1.5: Cross-Tenant Customer Data Isolation (Horizontal Escalation)
- [x] T2.2.1: Blank Inbound Email Body and Subject
- [x] T2.2.2: Large Email Body Payload
- [x] T2.2.3: Emoji and Non-ASCII Characters Only
- [x] T2.2.4: Celery Task Recovery on Redis Disconnect
- [x] T2.2.5: Intent Agent Low Confidence Handling
- [x] T2.3.1: Negative Lawn Dimension Input
- [x] T2.3.2: Extremely Large Dimension (Out of Bounds)
- [x] T2.3.3: Booking Scheduling in the Past
- [x] T2.3.4: Overlapping Schedule Conflict
- [x] T2.3.5: Non-Operational Hours Scheduling
- [x] T2.4.1: Out-of-Bounds Pagination
- [x] T2.4.2: SQL Wildcard Character Searching
- [x] T2.4.3: Customer Profile Email Collision
- [x] T2.4.4: Requesting Non-Existent Customer ID
- [x] T2.4.5: Deleting Customer with Active Jobs
- [x] T2.5.1: Negative Custom Price Line Items
- [x] T2.5.2: Invoicing a Job with No Logged Tasks
- [x] T2.5.3: Duplicate Invoice Generation Prevention
- [x] T2.5.4: Payment Gateway Gateway Timeout Retry
- [x] T2.5.5: Expired / Overdue Cron Check
- [x] T2.6.1: RAG Search with Unmatched Query Context
- [x] T2.6.2: Empty Chat Query Submission
- [x] T2.6.3: Prompt Injection Protection
- [x] T2.6.4: pgvector Database Connection Loss
- [x] T2.6.5: Chatbot Rate Limiting

### Tier 3: Cross-Feature Combinations (6 Cases)
- [x] T3.1: JWT RBAC Integration with AI Agent Execution (Auth + Agents)
- [x] T3.2: API + Database + pgvector Document RAG Flow (API + DB + Vector)
- [x] T3.3: AI Email Parser, Sentiment Tagging, and Escalation Task Chain (Inbox + Sentiment + Escalation + Celery)
- [x] T3.4: Job Scheduling, CRM History, and Calendar Sync (Scheduling + CRM + Celery)
- [x] T3.5: Job Completion, Invoice Calculation, and Payment Lifecycles (CRM + Invoicing + Webhook)
- [x] T3.6: Prompt Upgrades, Validation Guardrails, and Fallback Engine (DB Prompt Engine + Output Validator)

### Tier 4: Real-World Application Scenarios (5 Cases)
- [x] T4.1: Standard Customer Journey: From Email Inquiry to Booking
- [x] T4.2: Urgent Customer Escalation: Delayed Crew Recovery
- [x] T4.3: Fully Automated Monthly Billing & Collection
- [x] T4.4: Support Chatbot RAG Resolution and Scheduling Transition
- [x] T4.5: System Prompts Maintenance & Output Self-Correction
