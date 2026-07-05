# Original User Request

## Initial Request — 2026-07-03T16:23:57Z

# Teamwork Project Prompt — Draft

> Status: Launched
> Goal: Craft prompt → get user approval → delegate to teamwork_preview

Build AutoLand AI — a production-grade, AI-powered customer operations platform for landscaping businesses. It features a FastAPI/PostgreSQL backend with Celery/Redis, LangGraph AI agents, and a Next.js 14 frontend.

Working directory: c:\Mine\code\Interview\AutoLand\autoland-ai
Integrity mode: demo

## Requirements

### R1. Project Scaffold & Database (Phases 1-3)
Initialize a monorepo with a `docker-compose.yml` defining postgres, redis, backend, frontend, celery, and pgadmin. Implement 14 SQLAlchemy models with Alembic migrations. Implement JWT-based RBAC authentication (admin, operations, customer) with rate limiting.

### R2. AI Agents & Backend Endpoints (Phases 4, 5, 6, 7)
Implement 8 independent LangGraph agents (Intent, Email, Quote, Scheduling, Sentiment, Escalation, CRM, Invoice) with prompt versions and structured outputs. Build paginated RESTful endpoints for core entities. Build a pgvector RAG chatbot. Setup Celery tasks for async processing (email processing, invoices, reports).

### R3. Frontend Dashboard (Phase 8)
Build a Next.js 14 App Router dashboard using Tailwind CSS and shadcn/ui. Include KPI cards, an inbox with intent/sentiment badges, quoting/booking tables, and Recharts analytics.

### R4. Quality Control, Data Seeding & Security (Phases 9-12)
Implement AI output validation (pricing, hallucination, grammar). Seed 5,000 synthetic customers and related data via a script. Apply security hardening (XSS, CSRF, parameterization). Generate comprehensive documentation (README, ARCHITECTURE, API, DATABASE, AI_DESIGN, DEPLOYMENT, SECURITY).

## Acceptance Criteria

### Scaffold & Core
- [ ] `docker compose up --build` completes without errors
- [ ] FastAPI `/health` endpoint returns 200 OK
- [ ] Alembic migrations apply successfully to create 14 tables

### Quality & Delivery
- [ ] Every phase includes passing unit tests (Pytest for backend, Jest for frontend)
- [ ] All AI prompts are stored in the database, not hardcoded
- [ ] Frontend dashboard connects to the live backend (no mock data)
- [ ] No hardcoded secrets exist in the codebase
