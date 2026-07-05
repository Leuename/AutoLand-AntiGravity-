## 2026-07-03T20:52:20Z

You are the Explorer for Milestone 4: REST API & Celery Tasks.
Your working directory is c:\Mine\code\Interview\AutoLand\.agents\explorer_m4.
Your task is to analyze and design the core REST API endpoints and Celery background tasks for AutoLand AI.
Specifically:
1. RESTful API endpoints:
   - Design paginated CRUD endpoints for: `Customer`, `Property`, `Quote`, `Job`, `Invoice`, and `EmailMessage` models.
   - The endpoints must be registered under `/api/v1` and protected by RBAC dependencies (e.g. customer endpoints restricted to operations/admin or own customer profile; quotes/jobs/invoices restricted based on roles).
   - Support standard paginated response metadata (total count, items list, page, size).
2. Celery background tasks:
   - Design async tasks in `backend/app/tasks/async_tasks.py` (or similar) for:
     * Email Message Processing: processes incoming email, triggers AI intent/sentiment parsing (placeholder for now), updates email status.
     * Invoice Generation: generates invoice record and schedules payment due reminders.
     * Weekly Operations Report: compiles total jobs completed, quotes accepted, and invoices paid, storing or emailing the results.
   - Configure Celery worker setup to run tasks asynchronously backed by Redis.
3. Unit tests:
   - Design tests in `backend/app/tests/test_api.py` and `backend/app/tests/test_tasks.py` verifying API endpoint pagination and CRUD operations, RBAC endpoint protection, and Celery task execution.

Write your analysis and design blueprints to c:\Mine\code\Interview\AutoLand\.agents\explorer_m4\analysis.md and send a handoff message to the Project Orchestrator (Conversation ID: 19f16d17-eab7-407d-b47a-54923b2a3d67).
