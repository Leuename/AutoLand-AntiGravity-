## 2026-07-03T20:40:49Z
You are the Worker for Milestone 2: Database Schema & Alembic.
Your working directory is c:\Mine\code\Interview\AutoLand\.agents\worker_m2.
Your task is to implement the database models and Alembic migrations for AutoLand AI, exactly as planned in c:\Mine\code\Interview\AutoLand\.agents\explorer_m2\analysis.md.

Specifically:
1. Update `backend/app/db/base.py` to declare the modern SQLAlchemy 2.0 Base class using `DeclarativeBase`.
2. Write the 15 database models in `backend/app/db/models.py` (User, Customer, Property, Quote, Job, Invoice, EmailMessage, AIPrompt, AgentLog, SchedulingSlot, Document, AuditLog, Setting, RateLimitLog, Escalation).
3. Import `app.db.models` inside `backend/alembic/env.py` to ensure Alembic auto-discovery works correctly.
4. Run/propose the command to generate the migration: `docker compose exec backend alembic revision --autogenerate -m "initial_migration"`.
5. Modify the generated migration script in `backend/alembic/versions/` to execute `op.execute("CREATE EXTENSION IF NOT EXISTS vector")` before any tables are created in the `upgrade` method. Add the corresponding drop command in the `downgrade` method.
6. Apply the migrations to the PostgreSQL database container: `docker compose exec backend alembic upgrade head`.
7. Verify that:
   - The migrations apply successfully without errors.
   - All 15 tables are successfully created in the database.
   - Run python code inside the container to connect and inspect the database tables to verify they exist.
8. Write a handoff report at `c:\Mine\code\Interview\AutoLand\.agents\worker_m2\handoff.md` detailing the migration output, python inspect output, and verifying the schema.

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A Forensic Auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.
