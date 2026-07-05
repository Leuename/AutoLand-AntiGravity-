# Project Context: AutoLand AI

## Overview
AutoLand AI is a production-grade, AI-powered customer operations platform for landscaping businesses. It features:
1. **Backend**: FastAPI with PostgreSQL, Celery, Redis, and LangGraph.
2. **Database**: PostgreSQL with pgvector for RAG chatbot support, structured with 14 SQLAlchemy models.
3. **AI Agents**: LangGraph system coordinating 8 independent agents (Intent, Email, Quote, Scheduling, Sentiment, Escalation, CRM, Invoice) with versioned prompts stored in PostgreSQL.
4. **Frontend**: Next.js 14 App Router, Tailwind CSS, shadcn/ui.
5. **Testing & QA**: E2E tests, Unit tests (Pytest/Jest), adversarial coverage hardening.
6. **Data Seeding**: Script seeding 5,000 synthetic customers and related transactions.

## Working Directory
`c:\Mine\code\Interview\AutoLand\autoland-ai`

## Key Requirements & Acceptance Criteria
- **Scaffold & DB**:
  - `docker-compose.yml` with backend, frontend, postgres, redis, celery, pgadmin.
  - FastAPI `/health` endpoint returning `200 OK`.
  - Alembic migrations creating 14 tables in Postgres.
- **Security & Core**:
  - JWT-based Role-Based Access Control (RBAC) supporting admin, operations, and customer roles.
  - Rate limiting on API endpoints.
  - Security hardening against XSS, CSRF, and SQL Injection (parameterization).
  - No hardcoded secrets.
- **AI Agents**:
  - 8 LangGraph agents with structured outputs.
  - Versioned prompts stored in the database.
  - pgvector RAG chatbot backend.
  - celerey tasks for async processing.
- **Frontend**:
  - Next.js 14 dashboard using Tailwind and shadcn/ui.
  - Recharts analytics, Inbox with badges, quoting/booking tables.
  - No mock data (connects to live backend).
- **Tests & Quality**:
  - Passing Pytest (backend) and Jest (frontend) unit tests.
  - 5,000 synthetic records database seeding script.
  - Comprehensive documentation.

## Current State
- Monorepo directory `autoland-ai/` does not yet exist.
- Project Orchestrator initialized.
