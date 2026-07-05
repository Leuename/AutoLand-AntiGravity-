## Challenge Summary

**Overall risk assessment**: HIGH

The E2E test suite and mock server exhibit critical robustness flaws. While 59 out of 71 tests pass under standard conditions, there are 12 failures due to host-system DNS/IP socket resolution conflicts, test synchronisation timing errors, mock server RAG search indexing discrepancies, and vulnerability to crashing on malformed payloads.

---

## Challenges

### [Critical] Challenge 1: Unhandled Server Exceptions and Lack of Request Isolation
- **Assumption challenged**: The mock server assumes all incoming JSON payloads match expected shapes and data types. Specifically, it assumes properties like `body` or `query` are always strings when they exist.
- **Attack scenario**: Sending a non-string payload to chatbot query or webhook endpoints (e.g., `payload = { query: {} }` or `payload = { body: [] }`) causes the Node.js server to run `query.trim()` or `body.toLowerCase()`. Since these methods do not exist on objects/arrays, Node.js throws an unhandled `TypeError` and crashes the entire process.
- **Blast radius**: Critical. The mock server process exits completely. This results in connection refused errors (`connect ECONNREFUSED ::1:8000`) for all subsequent tests in the suite.
- **Mitigation**:
  1. Wrap request routing in a `try/catch` block.
  2. Implement robust type checking before invoking string operations (e.g., `if (typeof query !== 'string') return sendError(400, 'Invalid query format');`).

### [High] Challenge 2: Dual-Stack Socket Resolution Bypasses Rate Limiter
- **Assumption challenged**: The mock server assumes connections from localhost will consistently map to a single client IP (e.g. `127.0.0.1`), allowing a simple `clientIp + '_login'` lookup to enforce rate limits.
- **Attack scenario**: On Windows dual-stack machines, localhost resolves to both IPv4 (`127.0.0.1`) and IPv6 (`::1`). Playwright's client pool oscillates between these two endpoints, distributing rate-limited requests across separate buckets.
- **Blast radius**: High. Security controls are bypassed. In test `T2.1.3`, the client fires 62 requests but receives a `401` status (limit bypassed) instead of a `429` status because the rate-limit pool did not accumulate 60 requests on a single IP socket.
- **Mitigation**: Normalize client IP addresses in the request handler (e.g., map `::1` or `::ffff:127.0.0.1` to `127.0.0.1`) before looking up rate limits.

### [Medium] Challenge 3: Async Element Synchronisation Flaws
- **Assumption challenged**: The tests assume elements on the page update synchronously after tab selection.
- **Attack scenario**: In `T1.3.5: Job Rescheduling by Operations`, the test logs in, clicks the quotes tab, and immediately attempts to fill `#job-date-input`. However, `#job-date-input` resides within `#ops-reschedule-card`, which is only made visible *after* the asynchronous fetch to `/api/v1/jobs` returns a scheduled job.
- **Blast radius**: Medium. Intermittent locator timeouts and test failures depending on host execution speed and network latency.
- **Mitigation**: Replace immediate action with explicit visibility waiting (e.g. `await expect(quotesPageOps.jobDateInput).toBeVisible()`).

### [Medium] Challenge 4: RAG Keyword Search Indexing Fragility
- **Assumption challenged**: The chatbot RAG search assumes a primitive whitespace split and keyword length check is sufficient to match documentation contexts.
- **Attack scenario**: When a document contains punctuation or complex structures, or the search query contains punctuation (e.g., `use?`), the matching logic splits words poorly, failing to locate the document in memory and fallback to default "I couldn't find information..." responses.
- **Blast radius**: Medium. Causes functional failures in test cases evaluating RAG capabilities (such as `T3.2`).
- **Mitigation**: Clean punctuation from query terms before evaluating matches (e.g., `queryLower.replace(/[?.!,]/g, '').split(/\s+/)`).

### [Low] Challenge 5: Page Object Model Parameter Mismatch
- **Assumption challenged**: Page Object Models verify and enforce correct ID types when executing UI transitions.
- **Attack scenario**: In `T3.5`, `invoicingPageCust.viewInvoice(job.id)` is called. The parameter `job.id` (starts with `job_`) is passed into `viewInvoice`, which expects an `invoiceId` (starts with `inv_`). This mismatch forces the POM to click `.view-invoice-btn.first()`, which relies on non-deterministic ordering of list items.
- **Blast radius**: Low. Harder to debug test suite race conditions.
- **Mitigation**: Correctly lookup or extract the generated invoice ID in the test body instead of passing a job ID.

---

## Stress Test Results

| Scenario / Input | Expected Behavior | Actual Behavior | Result |
|---|---|---|---|
| Malformed JSON body (`{ body: {} }`) to `/api/v1/inbox/webhook` | 400 Bad Request / 422 Unprocessable | `TypeError` crashes Node.js server | **FAIL** |
| Empty query (`{ query: {} }`) to `/api/v1/chatbot/query` | 400 Bad Request / 422 Unprocessable | `TypeError` crashes Node.js server | **FAIL** |
| 62 Login requests on localhost | 429 Too Many Requests | 401 Unauthorized (rate limits split/bypassed) | **FAIL** |
| Operations reschedule job right after tab click | Wait for card and successfully reschedule | Element not visible timeout | **FAIL** |
| RAG search with punctuation query ("lawn mowers use?") | Match eco-friendly lawn mower policy | Returned default fallback agent message | **FAIL** |

---

## Unchallenged Areas

- **OAuth / Identity Provider Integration** — Out of scope. The authentication relies solely on a mock bearer token generator (`token_${role}_${userId}`).
- **Document Vector Embeddings (pgvector)** — Out of scope. The database and vector index are mocked entirely in-memory using array filters.
