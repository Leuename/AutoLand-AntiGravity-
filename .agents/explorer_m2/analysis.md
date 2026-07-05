# Database Schema Design Analysis & Alembic Integration (Milestone 2)

## 1. Overview & Architectural Decisions

This document details the database schema design and Alembic migration configuration for **AutoLand AI**.

### Core Tech Stack Decisions
- **SQLAlchemy 2.0 Async Syntax**: Leverages type annotations (`Mapped` and `mapped_column`) and async pg_driver support (`asyncpg`).
- **UUID Keys**: Every entity uses a UUID primary key (`uuid.uuid4`), which prevents ID enumeration and is essential for distributed systems and client-side ID generation.
- **pgvector Integration**: The `Document` entity integrates `pgvector.sqlalchemy` using a 1536-dimension float vector for semantic search/RAG.
- **Cascading Deletes**: Relationships are modeled with explicit cascade behavior (e.g., deleting a Customer automatically cascading to delete Properties, Quotes, Jobs, Invoices, and Escalations to maintain referential integrity).

---

## 2. Table-by-Table Specifications

Here is the catalog of the 15 database tables (including `rate_limit_logs` along with `settings`):

| # | Entity | Table Name | Key Columns | Relationships | Purpose |
|---|---|---|---|---|---|
| 1 | `User` | `users` | `id` (PK, UUID)<br>`email` (Unique, Index) | `customer` (1:1)<br>`audit_logs` (1:N)<br>`assigned_escalations` (1:N) | Authentication, RBAC (admin, operations, customer) |
| 2 | `Customer` | `customers` | `id` (PK, UUID)<br>`user_id` (FK, Unique, Nullable)<br>`email` (Unique, Index) | `user` (1:1)<br>`properties` (1:N)<br>`quotes` (1:N)<br>`jobs` (1:N)<br>`invoices` (1:N)<br>`email_messages` (1:N)<br>`escalations` (1:N) | Landscaping clients metadata |
| 3 | `Property` | `properties` | `id` (PK, UUID)<br>`customer_id` (FK, Cascade) | `customer` (N:1)<br>`quotes` (1:N)<br>`jobs` (1:N) | Associated client properties, size & type details |
| 4 | `Quote` | `quotes` | `id` (PK, UUID)<br>`customer_id` (FK)<br>`property_id` (FK) | `customer` (N:1)<br>`property` (N:1)<br>`jobs` (1:N) | Pricing quotes (draft, sent, accepted, rejected) |
| 5 | `Job` | `jobs` | `id` (PK, UUID)<br>`customer_id` (FK)<br>`property_id` (FK)<br>`quote_id` (FK, Nullable) | `customer` (N:1)<br>`property` (N:1)<br>`quote` (N:1)<br>`invoices` (1:N)<br>`scheduling_slots` (1:N) | Scheduled landscaping jobs/tickets and timelines |
| 6 | `Invoice` | `invoices` | `id` (PK, UUID)<br>`customer_id` (FK)<br>`job_id` (FK, Nullable) | `customer` (N:1)<br>`job` (N:1) | Billing invoices and payment statuses |
| 7 | `EmailMessage` | `email_messages` | `id` (PK, UUID)<br>`customer_id` (FK, Nullable) | `customer` (N:1)<br>`escalations` (1:N) | Inbound/Outbound communications with AI analysis |
| 8 | `AIPrompt` | `ai_prompts` | `id` (PK, UUID)<br>`name` (Index)<br>`version` (Index) | *None* | Prompt template registry (Unique: name + version) |
| 9 | `AgentLog` | `agent_logs` | `id` (PK, UUID) | *None* | Audit trail for LangGraph runs with token counts |
| 10| `SchedulingSlot`| `scheduling_slots` | `id` (PK, UUID)<br>`job_id` (FK, Nullable) | `job` (N:1) | Bookable calendar scheduling slots |
| 11| `Document` | `documents` | `id` (PK, UUID) | *None* | Knowledge documents with vector embedding (pgvector) |
| 12| `AuditLog` | `audit_logs` | `id` (PK, UUID)<br>`user_id` (FK, Nullable) | `user` (N:1) | RBAC security auditing / event trail |
| 13| `Setting` | `settings` | `id` (PK, UUID)<br>`key` (Unique, Index) | *None* | System configurations stored as JSONB |
| 14| `RateLimitLog` | `rate_limit_logs` | `id` (PK, UUID) | *None* | Rate limiting tracking for API requests |
| 15| `Escalation` | `escalations` | `id` (PK, UUID)<br>`customer_id` (FK)<br>`email_message_id` (FK, Nullable)<br>`assigned_to` (FK, Nullable) | `customer` (N:1)<br>`email_message` (N:1)<br>`assignee` (N:1) | Ticket escalation for customer service |

---

## 3. Python Model Declarations (SQLAlchemy 2.0)

We propose creating a new file `autoland-ai/backend/app/db/models.py` with the following clean, syntactically correct SQLAlchemy 2.0 implementations:

```python
import uuid
from datetime import datetime
from decimal import Decimal
from typing import List, Optional

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.sql import func
from pgvector.sqlalchemy import Vector

from app.db.base import Base

class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(50), default="customer", nullable=False)  # admin, operations, customer
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    # Relationships
    customer: Mapped[Optional["Customer"]] = relationship(
        "Customer", back_populates="user", uselist=False, passive_deletes=True
    )
    audit_logs: Mapped[List["AuditLog"]] = relationship("AuditLog", back_populates="user")
    assigned_escalations: Mapped[List["Escalation"]] = relationship("Escalation", back_populates="assignee")


class Customer(Base):
    __tablename__ = "customers"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), unique=True, nullable=True
    )
    first_name: Mapped[str] = mapped_column(String(100), nullable=False)
    last_name: Mapped[str] = mapped_column(String(100), nullable=False)
    phone: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    # Relationships
    user: Mapped[Optional["User"]] = relationship("User", back_populates="customer")
    properties: Mapped[List["Property"]] = relationship(
        "Property", back_populates="customer", cascade="all, delete-orphan"
    )
    quotes: Mapped[List["Quote"]] = relationship(
        "Quote", back_populates="customer", cascade="all, delete-orphan"
    )
    jobs: Mapped[List["Job"]] = relationship(
        "Job", back_populates="customer", cascade="all, delete-orphan"
    )
    invoices: Mapped[List["Invoice"]] = relationship(
        "Invoice", back_populates="customer", cascade="all, delete-orphan"
    )
    email_messages: Mapped[List["EmailMessage"]] = relationship("EmailMessage", back_populates="customer")
    escalations: Mapped[List["Escalation"]] = relationship(
        "Escalation", back_populates="customer", cascade="all, delete-orphan"
    )


class Property(Base):
    __tablename__ = "properties"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    customer_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("customers.id", ondelete="CASCADE"), nullable=False
    )
    address: Mapped[str] = mapped_column(String(255), nullable=False)
    city: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    state: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    zip_code: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    size_sqft: Mapped[float] = mapped_column(Float, nullable=False)
    property_type: Mapped[str] = mapped_column(String(50), nullable=False)  # residential, commercial
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    # Relationships
    customer: Mapped["Customer"] = relationship("Customer", back_populates="properties")
    quotes: Mapped[List["Quote"]] = relationship(
        "Quote", back_populates="property", cascade="all, delete-orphan"
    )
    jobs: Mapped[List["Job"]] = relationship(
        "Job", back_populates="property", cascade="all, delete-orphan"
    )


class Quote(Base):
    __tablename__ = "quotes"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    customer_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("customers.id", ondelete="CASCADE"), nullable=False
    )
    property_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("properties.id", ondelete="CASCADE"), nullable=False
    )
    status: Mapped[str] = mapped_column(String(50), default="draft", nullable=False)  # draft, sent, accepted, rejected
    amount: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    valid_until: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    # Relationships
    customer: Mapped["Customer"] = relationship("Customer", back_populates="quotes")
    property: Mapped["Property"] = relationship("Property", back_populates="quotes")
    jobs: Mapped[List["Job"]] = relationship("Job", back_populates="quote")


class Job(Base):
    __tablename__ = "jobs"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    customer_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("customers.id", ondelete="CASCADE"), nullable=False
    )
    property_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("properties.id", ondelete="CASCADE"), nullable=False
    )
    quote_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("quotes.id", ondelete="SET NULL"), nullable=True
    )
    status: Mapped[str] = mapped_column(String(50), default="scheduled", nullable=False)  # scheduled, in_progress, completed, cancelled
    scheduled_start: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    scheduled_end: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    actual_start: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    actual_end: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    # Relationships
    customer: Mapped["Customer"] = relationship("Customer", back_populates="jobs")
    property: Mapped["Property"] = relationship("Property", back_populates="jobs")
    quote: Mapped[Optional["Quote"]] = relationship("Quote", back_populates="jobs")
    invoices: Mapped[List["Invoice"]] = relationship(
        "Invoice", back_populates="job", cascade="all, delete-orphan"
    )
    scheduling_slots: Mapped[List["SchedulingSlot"]] = relationship("SchedulingSlot", back_populates="job")


class Invoice(Base):
    __tablename__ = "invoices"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    customer_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("customers.id", ondelete="CASCADE"), nullable=False
    )
    job_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("jobs.id", ondelete="SET NULL"), nullable=True
    )
    status: Mapped[str] = mapped_column(String(50), default="unpaid", nullable=False)  # unpaid, paid, overdue, void
    amount: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    due_date: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    paid_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    # Relationships
    customer: Mapped["Customer"] = relationship("Customer", back_populates="invoices")
    job: Mapped[Optional["Job"]] = relationship("Job", back_populates="invoices")


class EmailMessage(Base):
    __tablename__ = "email_messages"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    customer_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("customers.id", ondelete="SET NULL"), nullable=True
    )
    direction: Mapped[str] = mapped_column(String(20), nullable=False)  # inbound, outbound
    sender: Mapped[str] = mapped_column(String(255), nullable=False)
    recipient: Mapped[str] = mapped_column(String(255), nullable=False)
    subject: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    intent: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    sentiment: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    status: Mapped[str] = mapped_column(String(50), default="pending", nullable=False)  # pending, processed, failed
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    # Relationships
    customer: Mapped[Optional["Customer"]] = relationship("Customer", back_populates="email_messages")
    escalations: Mapped[List["Escalation"]] = relationship("Escalation", back_populates="email_message")


class AIPrompt(Base):
    __tablename__ = "ai_prompts"
    __table_args__ = (
        UniqueConstraint("name", "version", name="uq_ai_prompt_name_version"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(100), index=True, nullable=False)
    version: Mapped[str] = mapped_column(String(20), index=True, nullable=False)
    prompt_text: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)


class AgentLog(Base):
    __tablename__ = "agent_logs"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    agent_name: Mapped[str] = mapped_column(String(100), nullable=False)
    run_id: Mapped[Optional[uuid.UUID]] = mapped_column(UUID(as_uuid=True), nullable=True)
    inputs: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    outputs: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    tokens_used: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    validation_status: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)  # passed, failed, flagged
    validation_errors: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class SchedulingSlot(Base):
    __tablename__ = "scheduling_slots"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    start_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True, nullable=False)
    end_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True, nullable=False)
    is_booked: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    job_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("jobs.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    # Relationships
    job: Mapped[Optional["Job"]] = relationship("Job", back_populates="scheduling_slots")


class Document(Base):
    __tablename__ = "documents"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    embedding: Mapped[Vector] = mapped_column(Vector(1536), nullable=False)  # pgvector Vector type (e.g. OpenAI ada-002)
    metadata_json: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    action: Mapped[str] = mapped_column(String(100), nullable=False)
    ip_address: Mapped[Optional[str]] = mapped_column(String(45), nullable=True)
    resource: Mapped[str] = mapped_column(String(100), nullable=False)
    resource_id: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    old_values: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    new_values: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    # Relationships
    user: Mapped[Optional["User"]] = relationship("User", back_populates="audit_logs")


class Setting(Base):
    __tablename__ = "settings"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    key: Mapped[str] = mapped_column(String(100), unique=True, index=True, nullable=False)
    value: Mapped[dict] = mapped_column(JSONB, nullable=False)
    description: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)


class RateLimitLog(Base):
    __tablename__ = "rate_limit_logs"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    ip_address: Mapped[str] = mapped_column(String(45), index=True, nullable=False)
    endpoint: Mapped[str] = mapped_column(String(255), nullable=False)
    request_count: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    window_start: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class Escalation(Base):
    __tablename__ = "escalations"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    customer_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("customers.id", ondelete="CASCADE"), nullable=False
    )
    email_message_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("email_messages.id", ondelete="SET NULL"), nullable=True
    )
    status: Mapped[str] = mapped_column(String(50), default="pending", nullable=False)  # pending, in_progress, resolved, closed
    priority: Mapped[str] = mapped_column(String(50), default="medium", nullable=False)  # low, medium, high, urgent
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    assigned_to: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    # Relationships
    customer: Mapped["Customer"] = relationship("Customer", back_populates="escalations")
    email_message: Mapped[Optional["EmailMessage"]] = relationship("EmailMessage", back_populates="escalations")
    assignee: Mapped[Optional["User"]] = relationship("User", back_populates="assigned_escalations")
```

---

## 4. Alembic Auto-Detection Configuration

### Step 1: Replace Base Class with SQLAlchemy 2.0 Style
Update `autoland-ai/backend/app/db/base.py` to use `DeclarativeBase` so that typing annotations (`Mapped[...]`) function correctly:

```python
from sqlalchemy.orm import DeclarativeBase

class Base(DeclarativeBase):
    pass
```

### Step 2: Auto-Discover Models in Alembic
Alembic's autogenerate feature inspects the `metadata` property of the base class. For Alembic to detect the tables, all model files must be imported into Python's memory space before `Base.metadata` is retrieved.

To accomplish this cleanly without creating circular import dependencies, modify `autoland-ai/backend/alembic/env.py` to import `app.db.models`:

```python
# env.py - Around line 11-15
# Core app configuration imports
from app.core.config import settings
from app.db.base import Base
import app.db.models  # <--- CRITICAL: Import models to register them on Base.metadata

target_metadata = Base.metadata
```

---

## 5. Initial Migration Generation & pgvector Integration

### Generating the Migration
Once the configuration is in place, the developer should execute:

```bash
docker compose exec backend alembic revision --autogenerate -m "initial_migration"
```

This creates a new migration file under `autoland-ai/backend/alembic/versions/`.

### CRITICAL: pgvector Extension Activation
Because `pgvector` requires a PostgreSQL extension, and Alembic's `--autogenerate` does **not** auto-detect the need to create the extension, the developer **must** manually modify the generated migration script to enable the extension before any tables containing `Vector` fields are created.

In the generated script (e.g. `XXXXX_initial_migration.py`):

1. **Import `pgvector` in the migration file** (optional, but standard pgvector usage compiles fine with standard types in autogenerated code).
2. **Add `op.execute("CREATE EXTENSION IF NOT EXISTS vector")`** as the first line of the `upgrade()` function.
3. **Add `op.execute("DROP EXTENSION IF EXISTS vector")`** (optional, but typical for complete rollback) to the end of the `downgrade()` function.

Example snippet from the migration script:

```python
def upgrade() -> None:
    # 1. Enable the vector extension first!
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")
    
    # 2. Autogenerated table creation follows
    op.create_table('users', ...)
    ...
    op.create_table('documents',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('title', sa.String(length=255), nullable=False),
        sa.Column('content', sa.Text(), nullable=False),
        sa.Column('embedding', pgvector.sqlalchemy.Vector(dim=1536), nullable=False), # compiled Vector type
        sa.Column('metadata_json', postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.PrimaryKeyConstraint('id')
    )
    ...

def downgrade() -> None:
    ...
    # Drop tables...
    op.drop_table('documents')
    ...
    # Optionally drop the extension
    op.execute("DROP EXTENSION IF EXISTS vector")
```

---

## 6. Verification Method

To independently verify the database schemas and Alembic migration flow:

1. **Spin up the Postgres container** (if not already running):
   ```powershell
   docker compose up -d db
   ```
2. **Generate the migration**:
   ```powershell
   docker compose exec backend alembic revision --autogenerate -m "initial_migration"
   ```
3. **Review the generated migration script** in `backend/alembic/versions/` to verify all 15 tables are generated, and insert the `CREATE EXTENSION` line.
4. **Apply the migrations**:
   ```powershell
   docker compose exec backend alembic upgrade head
   ```
5. **Verify the database tables** using `pgAdmin` (at `http://localhost:5050`) or by connecting via `psql` / python shell to verify that all 15 tables exist in the schema and the `vector` extension is active.
