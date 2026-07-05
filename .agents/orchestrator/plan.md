# Project: AutoLand AI Implementation Plan

## Architecture
AutoLand AI is architected as a monorepo consisting of:
1. **FastAPI Backend**: Located in `backend/`, handles DB connection, REST APIs, LangGraph agent execution, and Celery task orchestration.
2. **Celery Worker**: Reuses backend code to process asynchronous background tasks (email processing, invoices, reports) backed by Redis.
3. **Next.js Frontend**: Located in `frontend/`, a modern dashboard built with Next.js 14 App Router, Tailwind CSS, and shadcn/ui.
4. **PostgreSQL Database**: Configured with pgvector for vector search.
5. **Redis**: Used as Celery broker and rate limit backend.

### Code Layout
```
c:\Mine\code\Interview\AutoLand\autoland-ai\
├── docker-compose.yml
├── backend/
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── alembic.ini
│   ├── alembic/
│   └── app/
│       ├── main.py
│       ├── core/           # Config, security, Celery app
│       ├── db/             # Models, session, migrations
│       ├── api/            # Routes (v1)
│       ├── agents/         # LangGraph agents & state definition
│       ├── tasks/          # Celery background tasks
│       └── tests/          # Pytest unit tests
├── frontend/
│   ├── Dockerfile
│   ├── package.json
│   ├── app/                # App Router dashboard
│   ├── components/         # Reusable UI elements
│   ├── lib/                # API client & helpers
│   └── __tests__/          # Frontend unit tests (Jest)
└── scripts/
    └── seed_data.py        # 5,000 synthetic records seed script
```

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|---|---|---|---|
| M1 | Scaffolding & Docker Setup | Monorepo layout, Dockerfiles, docker-compose.yml, base FastAPI, base Next.js | None | DONE (07c1286c) |
| M2 | Database Schema & Alembic | 14 SQLAlchemy models, Alembic configuration & initial migration | M1 | DONE (69c411e4) |
| M3 | Auth, RBAC & Rate Limiting | JWT-based authentication, admin/ops/customer RBAC, Redis-backed rate limiting | M2 | DONE (e84f1e5c) |
| M4 | REST API & Celery Tasks | RESTful API endpoints for core entities, Celery tasks for async work | M3 | DONE (2243bceb) |
| M5 | LangGraph AI Agents | 8 LangGraph agents, DB prompt versioning, structured output | M4 | IN_PROGRESS (431df727) |
| M6 | pgvector RAG Chatbot | pgvector document embedding and chat search endpoint | M4 | DONE |
| M7 | Next.js Frontend Dashboard | App Router dashboard, KPI cards, inbox, tables, Recharts analytics, API integration | M3, M4 | PLANNED |
| M8 | Data Seeding & Hardening | 5,000 synthetic records seeding script, CSRF/XSS, docs | M4, M7 | PLANNED |
| M9 | Final E2E & Victory Audit | Run tests, verify acceptance criteria, compile final handoff | M1-M8 | PLANNED |

## Interface Contracts
### Backend ↔ Frontend
- Authentication: JWT tokens returned in JSON body, sent in `Authorization: Bearer <token>` header.
- Content Type: `application/json` for all REST endpoints.
- Paginated response format:
  ```json
  {
    "items": [...],
    "total": 120,
    "page": 1,
    "size": 20
  }
  ```

### AI Agents ↔ Database
- Prompts are fetched from `AIPrompt` model by name and version.
- LangGraph runs are logged into `AgentLog` with structured inputs, outputs, and validation status.

### Celery Async Tasks
- Email message processor: triggers Intent, Sentiment, and Email LangGraph agents async.
- Invoice generation: triggers Invoice LangGraph agent and creates PDF invoice records.

## Detailed Agent Specifications (Revisions)

### M6 (Phase 6) — RAG Chatbot (Deterministic Adaptive Retrieval)

Implemented as a LangGraph subagent, `rag_query`, following the same
sequential subagent execution and semaphore constraints as every other
subagent in this document (8GB RAM limit, one subagent active at a time).

Serves: AI Chatbot (POST /chat) and the Email Response Agent (4b), called
directly as a subgraph node rather than duplicating retrieval logic.

#### Purpose

Avoid spending retrieval and generation tokens on queries that don't need
them (greetings, small talk, meta-questions about the assistant), while
still supporting queries that need more than one retrieval pass across
multiple documents.

#### Storage

`knowledge_base` table: (id, title, content, embedding vector(1536), source, created_at)

Document types to index:
- Landscaping service catalog (pricing, descriptions)
- Service area coverage map
- FAQ document (booking process, common complaints)
- Business policies
- Seasonal availability notes

Indexing pipeline: `scripts/index_documents.py`
Embedding generation on insert: OpenAI `text-embedding-3-small`, model name
read from `EMBEDDING_MODEL` env var
Retriever: LangChain `VectorStoreRetriever` backed by `pgvector`
Chunk size: 512 tokens, overlap: 64 tokens
Top-k: 8, no reranking step in this version

#### Graph flow

┌─────────────────────┐
│ classify_and_rewrite │
│  (single Instructor  │
│   call: classify +   │
│   rewrite query)     │
└──────────┬───────────┘
           │
┌──────────┼────────────────┐
no_retrieval        single_step or multi_step
    │                       │
┌───▼─────────────┐   ┌─────▼──────┐
│ generate_direct  │   │  retrieve  │◄────────────┐
└──────────────────┘   │ (pgvector  │             │
                        │  top-k=8)  │             │
                        └─────┬──────┘             │
                              │                     │
                        ┌─────▼──────┐              │
                        │   judge    │              │
                        │ (sufficient│              │
                        │  y/n)      │              │
                        └─────┬──────┘              │
                sufficient    │   not sufficient AND │
                OR max iters  │   iterations < max   │
                              │                      │
                 ┌────────────▼───┐        rewrite query,
                 │    generate     │        increment iteration
                 └─────────────────┘        (loops back up)

#### Nodes

| Node | Responsibility | Input | Output |
|---|---|---|---|
| classify_and_rewrite | Classify query as no_retrieval / single_step / multi_step and rewrite/expand it, in one Instructor call | Raw query | RetrievalClassification |
| retrieve | pgvector cosine top-k search, no reranking | Rewritten query | list[RetrievedChunk] |
| judge | Decide if retrieved context is sufficient to answer | Query + retrieved chunks | RAGJudgeResult |
| generate | Produce final answer from accumulated context | Query + all retrieved chunks | RAGResult |
| generate_direct | Produce a direct answer with no retrieval | Raw query | RAGResult |

#### Determinism rules

- max_iterations = 2, hard cap. The judge node cannot force a third
  retrieval pass regardless of its own assessment.
- Classification and rewriting happen in exactly one LLM call, never two.
- Every node returns a Pydantic model via Instructor. No raw string
  parsing or regex-based decision logic anywhere in the graph.
- State transitions are explicit LangGraph conditional edges, not agent
  free-choice. The graph structure itself is the source of truth for
  what happens next.

#### API

Expose as POST /chat endpoint.
Return: ChatResponse(message: str, sources: list[str], confidence: float, iterations: int)

- confidence: derived from the final judge result (sufficient=true = high,
  capped at max_iterations without sufficiency = lower)
- iterations: number of retrieval passes actually taken, used for
  debugging and cost tracking

### Section 4b — Email Response Agent
Input: Email text, extracted intent
Output: Draft response text
Behavior: Calls rag_query subagent (Phase 6) directly as a subgraph node to ground pricing, service area, and policy claims before drafting. This stays inside the same semaphore-controlled subagent chain, no separate Celery task is introduced for this call. If rag_query returns sufficient=false at max_iterations, or overall confidence is low, set requires_human_review=True.

### Database Updates
In Phase 2, table 12 (ai_logs), add one field: rag_iterations (nullable integer).
