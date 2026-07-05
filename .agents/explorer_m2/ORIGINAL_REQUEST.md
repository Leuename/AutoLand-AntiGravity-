## 2026-07-03T17:05:33Z

You are the Explorer for Milestone 2: Database Schema & Alembic.
Your working directory is c:\Mine\code\Interview\AutoLand\.agents\explorer_m2.
Your task is to design the 14 SQLAlchemy database models for AutoLand AI.
The models must cover all core entities and support the features in the ORIGINAL_REQUEST.md.
Specifically, design:
1. `User` (JWT Authentication, Roles: admin, operations, customer)
2. `Customer` (landscaping client info)
3. `Property` (property associated with a customer, size_sqft, type, address)
4. `Quote` (pricing quotes, status: draft, sent, accepted, rejected)
5. `Job` (scheduled landscaping jobs/tickets, status)
6. `Invoice` (billing invoices, status: unpaid, paid, overdue, amount, due_date)
7. `EmailMessage` (for inbound/outbound communication, intent, sentiment, status)
8. `AIPrompt` (storing prompt versions in the database, with fields: name, version, prompt_text, description)
9. `AgentLog` (audit trail for LangGraph runs: inputs, outputs, tokens, validation_status)
10. `SchedulingSlot` (calendar booking slots, start/end time, is_booked)
11. `Document` (RAG chatbot documents: title, content, vector embedding using pgvector)
12. `AuditLog` (RBAC action tracking)
13. `RateLimit` or `Setting` (key-value settings or rate limiting logs)
14. `Escalation` (for customer service ticket escalation)

For each model, define the database table name, columns, data types (e.g. UUID/Integer, String, DateTime, Enum, JSONB, vector for embeddings), foreign keys, and relationships.
Write the model definitions in a clear, syntactically correct Python design (using SQLAlchemy 2.0 async syntax).
Ensure pgvector integration is designed using the `pgvector.sqlalchemy` package.
Also, define how the Alembic initial migration script should be generated and how Alembic should dynamically auto-detect these models.
Write your analysis and database design schema to c:\Mine\code\Interview\AutoLand\.agents\explorer_m2\analysis.md and send a handoff message to the Project Orchestrator (Conversation ID: 19f16d17-eab7-407d-b47a-54923b2a3d67).
