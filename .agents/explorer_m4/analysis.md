# Milestone 4 Analysis & Design Blueprint: REST API & Celery Tasks

## 1. Executive Summary
This document provides the complete architecture and design blueprints for Milestone 4 (REST API & Celery Tasks) of AutoLand AI.
* **REST API**: We design paginated CRUD endpoints for `Customer`, `Property`, `Quote`, `Job`, `Invoice`, and `EmailMessage` registered under `/api/v1`. These are secured using Role-Based Access Control (RBAC) dependencies and enforce tenant isolation to prevent horizontal privilege escalation.
* **Celery Background Tasks**: We design asynchronous tasks for incoming email processing, invoice generation/reminders, and weekly operations reporting. These tasks run via a Celery worker backed by Redis and execute database interactions using an asynchronous database session adapter.
* **Unit Tests**: We design API and Celery task test suites (`test_api.py` and `test_tasks.py`) to verify CRUD, pagination, RBAC, horizontal isolation, and async worker executions.

---

## 2. REST API & Schema Design

### 2.1. Standard Pagination Schema
To ensure uniform paginated responses across all endpoints, we define a generic Pydantic wrapper schema:

```python
from typing import List, Generic, TypeVar
from pydantic import BaseModel

T = TypeVar("T")

class PaginatedResponse(BaseModel, Generic[T]):
    items: List[T]
    total: int
    page: int
    size: int
```

### 2.2. CRUD Schemas per Model
All schemas inherit from `BaseModel` and utilize Pydantic v2 conventions.

#### A. Customer Schemas
* **CustomerBase**: `first_name`, `last_name`, `phone`, `email`
* **CustomerCreate**: Extends `CustomerBase` (with optional `user_id` for linking a user account)
* **CustomerUpdate**: Optional fields of `CustomerBase`
* **CustomerResponse**: Extends `CustomerBase` with `id`, `user_id`, `created_at`, `updated_at`

#### B. Property Schemas
* **PropertyBase**: `address`, `city`, `state`, `zip_code`, `size_sqft`, `property_type` (residential / commercial)
* **PropertyCreate**: Extends `PropertyBase` with `customer_id`
* **PropertyUpdate**: Optional fields of `PropertyBase`
* **PropertyResponse**: Extends `PropertyBase` with `id`, `customer_id`, `created_at`, `updated_at`

#### C. Quote Schemas
* **QuoteBase**: `status` (draft / sent / accepted / rejected), `amount`, `description`, `valid_until`
* **QuoteCreate**: Extends `QuoteBase` with `customer_id`, `property_id`
* **QuoteUpdate**: Optional fields of `QuoteBase`
* **QuoteResponse**: Extends `QuoteBase` with `id`, `customer_id`, `property_id`, `created_at`, `updated_at`

#### D. Job Schemas
* **JobBase**: `status` (scheduled / in_progress / completed / cancelled), `scheduled_start`, `scheduled_end`, `actual_start`, `actual_end`, `description`
* **JobCreate**: Extends `JobBase` with `customer_id`, `property_id`, `quote_id`
* **JobUpdate**: Optional fields of `JobBase`
* **JobResponse**: Extends `JobBase` with `id`, `customer_id`, `property_id`, `quote_id`, `created_at`, `updated_at`

#### E. Invoice Schemas
* **InvoiceBase**: `status` (unpaid / paid / overdue / void), `amount`, `due_date`, `paid_at`
* **InvoiceCreate**: Extends `InvoiceBase` with `customer_id`, `job_id`
* **InvoiceUpdate**: Optional fields of `InvoiceBase`
* **InvoiceResponse**: Extends `InvoiceBase` with `id`, `customer_id`, `job_id`, `created_at`, `updated_at`

#### F. EmailMessage Schemas
* **EmailMessageBase**: `direction` (inbound / outbound), `sender`, `recipient`, `subject`, `body`, `intent`, `sentiment`, `status` (pending / processed / failed)
* **EmailMessageCreate**: Extends `EmailMessageBase` with `customer_id`
* **EmailMessageUpdate**: Optional fields of `EmailMessageBase`
* **EmailMessageResponse**: Extends `EmailMessageBase` with `id`, `customer_id`, `created_at`

---

## 3. Endpoint Specifications & RBAC Design

All routes are registered under the `/api/v1` prefix. Access to resources is controlled dynamically based on the requesting user's role (`admin`, `operations`, or `customer`). 

### 3.1. Tenant Isolation Helper
To prevent horizontal privilege escalation, we define a helper function to verify resource ownership if the requesting user is a customer:

```python
from fastapi import HTTPException, status
from app.db.models import User

def verify_owner_or_staff(current_user: User, resource_customer_id: uuid.UUID):
    """
    Enforces tenant isolation. 
    Allows access if the user is admin/operations, or if the user's customer record matches the resource.
    """
    if current_user.role in ["admin", "operations"]:
        return
    if not current_user.customer or current_user.customer.id != resource_customer_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: You do not own this resource."
        )
```

### 3.2. Endpoints Matrix

| Model | HTTP Method | Endpoint | RBAC Dependency | Logic / Filtering Behavior |
|---|---|---|---|---|
| **Customer** | GET | `/api/v1/customers` | `get_current_active_operations` | Returns paginated list of all customers. |
| | POST | `/api/v1/customers` | `get_current_active_operations` | Creates a new customer record. |
| | GET | `/api/v1/customers/{id}` | `get_current_active_user` | Retrievable by staff OR if `current_user.customer.id == id`. |
| | PUT | `/api/v1/customers/{id}` | `get_current_active_user` | Updatable by staff OR if `current_user.customer.id == id`. |
| | DELETE | `/api/v1/customers/{id}` | `get_current_active_operations` | Deletes customer. Restricted to staff only. |
| **Property** | GET | `/api/v1/properties` | `get_current_active_user` | Staff gets all properties (paginated); customer gets only their own properties. |
| | POST | `/api/v1/properties` | `get_current_active_user` | Staff can create for any customer; customer can only create for themselves (enforces `customer_id` check). |
| | GET | `/api/v1/properties/{id}` | `get_current_active_user` | Checks property ownership via `verify_owner_or_staff`. |
| | PUT | `/api/v1/properties/{id}` | `get_current_active_user` | Checks property ownership via `verify_owner_or_staff`. |
| | DELETE | `/api/v1/properties/{id}` | `get_current_active_operations` | Deletes property. Restricted to staff only. |
| **Quote** | GET | `/api/v1/quotes` | `get_current_active_user` | Staff gets all quotes (paginated); customer gets only their own quotes. |
| | POST | `/api/v1/quotes` | `get_current_active_operations` | Staff only creates quotes. |
| | GET | `/api/v1/quotes/{id}` | `get_current_active_user` | Checks quote ownership via `verify_owner_or_staff`. |
| | PUT | `/api/v1/quotes/{id}` | `get_current_active_operations` | Only staff can update quotes (e.g. adjust pricing, validity). |
| | PATCH | `/api/v1/quotes/{id}/accept` | `get_current_active_user` | Allows customer to accept/reject quote; checks ownership. |
| | DELETE | `/api/v1/quotes/{id}` | `get_current_active_operations` | Deletes quote. Restricted to staff only. |
| **Job** | GET | `/api/v1/jobs` | `get_current_active_user` | Staff gets all jobs; customer gets only their own jobs. |
| | POST | `/api/v1/jobs` | `get_current_active_operations` | Job bookings are scheduled by staff. |
| | GET | `/api/v1/jobs/{id}` | `get_current_active_user` | Checks job ownership via `verify_owner_or_staff`. |
| | PUT | `/api/v1/jobs/{id}` | `get_current_active_operations` | Re-scheduling or description adjustments by staff. |
| | DELETE | `/api/v1/jobs/{id}` | `get_current_active_operations` | Deletes job. Restricted to staff only. |
| **Invoice** | GET | `/api/v1/invoices` | `get_current_active_user` | Staff gets all invoices; customer gets only their own. |
| | POST | `/api/v1/invoices` | `get_current_active_operations` | Generated by staff or system task. |
| | GET | `/api/v1/invoices/{id}` | `get_current_active_user` | Checks invoice ownership via `verify_owner_or_staff`. |
| | PUT | `/api/v1/invoices/{id}` | `get_current_active_operations` | Adjusts amount or status manually. Staff only. |
| | DELETE | `/api/v1/invoices/{id}` | `get_current_active_operations` | Deletes invoice. Restricted to staff only. |
| **EmailMessage**| GET | `/api/v1/email-messages` | `get_current_active_user` | Staff gets all emails; customer gets only emails they sent/received. |
| | POST | `/api/v1/email-messages` | `get_current_active_operations` | Inbound ingestion or outbound sending via API. |
| | GET | `/api/v1/email-messages/{id}` | `get_current_active_user` | Checks email ownership via `verify_owner_or_staff`. |
| | PUT | `/api/v1/email-messages/{id}` | `get_current_active_operations` | Manual updates to status or intent. Staff only. |
| | DELETE | `/api/v1/email-messages/{id}` | `get_current_active_operations` | Deletes email log. Restricted to staff only. |

---

## 4. Celery Background Tasks Design

Celery runs as an independent process alongside the FastAPI server, listening to task requests broker-backed by Redis.

### 4.1. Worker Setup & Periodic Beat Configurations
In `app/tasks/celery_app.py`, tasks are registered automatically via autodiscovery. To run periodic tasks, we configure the Celery Beat schedule:

```python
from celery.schedules import crontab

celery.conf.beat_schedule = {
    "weekly-operations-report-scheduler": {
        "task": "app.tasks.async_tasks.generate_weekly_report",
        "schedule": crontab(day_of_week="monday", hour=8, minute=0),  # Weekly on Mondays at 8:00 AM UTC
    }
}
```

### 4.2. Asynchronous Database Session Management in Celery Tasks
Since FastAPI and Alembic utilize async SQL Alchemy (`postgresql+asyncpg`), but Celery workers execute tasks in standard sync threads, we must execute database operations within an event loop.
We define an async task runner utility:

```python
import asyncio
from typing import Callable, Any
from app.db.session import SessionLocal

def run_async_task(coro_func: Callable[..., Any], *args, **kwargs) -> Any:
    """Helper to run async coroutines within synchronous Celery task worker threads."""
    loop = asyncio.get_event_loop()
    if loop.is_running():
        # Fallback if an event loop is already active in this thread
        import nest_asyncio
        nest_asyncio.apply()
        return loop.run_until_complete(coro_func(*args, **kwargs))
    else:
        return asyncio.run(coro_func(*args, **kwargs))
```

### 4.3. Task 1: Email Message Processing (`process_incoming_email`)
* **Trigger**: Triggered asynchronously whenever a new inbound email is ingested via webhook.
* **Flow**:
  1. Fetch the `EmailMessage` record from the database.
  2. Parse the body using mock AI heuristics to extract intent and sentiment.
  3. If intent is `"escalate"` or sentiment is highly negative (e.g. `"negative"`, `"urgent"`), create an `Escalation` ticket linked to the customer.
  4. Update the `EmailMessage` record with intent, sentiment, and mark status as `"processed"`.

```python
from app.tasks.celery_app import celery
from app.db.models import EmailMessage, Escalation
from sqlalchemy.future import select
import logging

logger = logging.getLogger(__name__)

async def _process_incoming_email_impl(email_id: str):
    async with SessionLocal() as db:
        result = await db.execute(select(EmailMessage).filter(EmailMessage.id == email_id))
        email = result.scalars().first()
        if not email:
            logger.error(f"EmailMessage {email_id} not found.")
            return False
            
        # Placeholder for AI Intent & Sentiment parsing (simulating LangGraph classification)
        body_lower = email.body.lower()
        intent = "general_inquiry"
        sentiment = "neutral"
        
        if "quote" in body_lower or "price" in body_lower:
            intent = "quote_request"
        elif "cancel" in body_lower or "complaint" in body_lower or "terrible" in body_lower:
            intent = "escalate"
            sentiment = "negative"
            
        email.intent = intent
        email.sentiment = sentiment
        email.status = "processed"
        
        # Trigger escalation logic
        if intent == "escalate":
            escalation = Escalation(
                customer_id=email.customer_id,
                email_message_id=email.id,
                status="pending",
                priority="high" if sentiment == "negative" else "medium",
                reason=f"AI tagged escalation from email: {email.subject}"
            )
            db.add(escalation)
            
        await db.commit()
        return True

@celery.task(name="app.tasks.async_tasks.process_incoming_email")
def process_incoming_email(email_id: str):
    return run_async_task(_process_incoming_email_impl, email_id)
```

### 4.4. Task 2: Invoice Generation & Reminders (`generate_invoice`)
* **Trigger**: Triggered when a `Job` transitions to `completed`.
* **Flow**:
  1. Fetch the `Job` and its associated `Quote`.
  2. Generate a new `Invoice` record with status `"unpaid"`, due 14 days from now.
  3. Schedule a payment reminder task (`send_payment_reminder`) to run 3 days before the invoice due date using Celery's `eta` / `countdown` parameter.

```python
from app.db.models import Job, Invoice
from datetime import datetime, timedelta

async def _generate_invoice_impl(job_id: str):
    async with SessionLocal() as db:
        result = await db.execute(select(Job).filter(Job.id == job_id))
        job = result.scalars().first()
        if not job or job.status != "completed":
            logger.error(f"Job {job_id} not found or not completed.")
            return False
            
        # Check if invoice already exists
        existing_invoice = await db.execute(select(Invoice).filter(Invoice.job_id == job_id))
        if existing_invoice.scalars().first():
            logger.warning(f"Invoice for job {job_id} already exists. Skipping.")
            return False
            
        amount = 150.00  # Default fallback amount
        if job.quote:
            amount = float(job.quote.amount)
            
        due_date = datetime.utcnow() + timedelta(days=14)
        invoice = Invoice(
            customer_id=job.customer_id,
            job_id=job.id,
            amount=amount,
            due_date=due_date,
            status="unpaid"
        )
        db.add(invoice)
        await db.commit()
        await db.refresh(invoice)
        
        # Schedule Payment Reminder 3 days before due date
        reminder_eta = due_date - timedelta(days=3)
        send_payment_reminder.apply_async(args=[str(invoice.id)], eta=reminder_eta)
        return True

@celery.task(name="app.tasks.async_tasks.generate_invoice")
def generate_invoice(job_id: str):
    return run_async_task(_generate_invoice_impl, job_id)

@celery.task(name="app.tasks.async_tasks.send_payment_reminder")
def send_payment_reminder(invoice_id: str):
    # Sends SMS/Email notification (Mock implementation)
    logger.info(f"Payment reminder sent for invoice {invoice_id}")
    return True
```

### 4.5. Task 3: Weekly Operations Report (`generate_weekly_report`)
* **Trigger**: Scheduled via Celery Beat (runs every Monday morning).
* **Flow**:
  1. Compute metrics for the previous week: jobs completed, quotes accepted, invoices paid.
  2. Print summary / store details in database or trigger email notifications to admin/operations staff.

```python
from app.db.models import Quote, Invoice

async def _generate_weekly_report_impl():
    async with SessionLocal() as db:
        one_week_ago = datetime.utcnow() - timedelta(days=7)
        
        # Completed Jobs
        jobs_res = await db.execute(
            select(Job).filter(Job.status == "completed", Job.actual_end >= one_week_ago)
        )
        jobs_completed = len(jobs_res.scalars().all())
        
        # Accepted Quotes
        quotes_res = await db.execute(
            select(Quote).filter(Quote.status == "accepted", Quote.updated_at >= one_week_ago)
        )
        quotes_accepted = len(quotes_res.scalars().all())
        
        # Invoices Paid and Total Collected
        invoices_res = await db.execute(
            select(Invoice).filter(Invoice.status == "paid", Invoice.paid_at >= one_week_ago)
        )
        invoices = invoices_res.scalars().all()
        invoices_paid_count = len(invoices)
        total_collected = sum(inv.amount for inv in invoices)
        
        report_summary = (
            f"Weekly Report ({one_week_ago.date()} to {datetime.utcnow().date()}):\n"
            f"- Jobs Completed: {jobs_completed}\n"
            f"- Quotes Accepted: {quotes_accepted}\n"
            f"- Invoices Paid: {invoices_paid_count} (Total Revenue: ${total_collected:,.2f})"
        )
        logger.info(report_summary)
        
        # In a real environment, send emails to all users with role 'admin'/'operations'
        return report_summary

@celery.task(name="app.tasks.async_tasks.generate_weekly_report")
def generate_weekly_report():
    return run_async_task(_generate_weekly_report_impl)
```

---

## 5. Unit Testing Design

We structure tests under `backend/app/tests/test_api.py` and `backend/app/tests/test_tasks.py`.

### 5.1. API Unit Tests Blueprint (`test_api.py`)

#### A. Setup & Fixtures
We seed the test database using standard SQLAlchemy transactions, cleaning up before and after each test.
* `admin_client`: authenticated `AsyncClient` with `admin` role headers.
* `ops_client`: authenticated `AsyncClient` with `operations` role headers.
* `customer_client_a`: authenticated `AsyncClient` for Customer A.
* `customer_client_b`: authenticated `AsyncClient` for Customer B.

#### B. Test Cases Matrix

1. **Pagination Integrity (`test_customer_pagination`)**
   * Action: Seed 15 customer entries. Request `GET /api/v1/customers?page=2&size=5` using `ops_client`.
   * Assertions: `status_code == 200`, `total == 15`, `len(items) == 5`, `page == 2`, `size == 5`.

2. **RBAC Endpoint Protection (`test_rbac_restrictions`)**
   * Action: Request `POST /api/v1/quotes` from `customer_client_a`.
   * Assertion: `status_code == 403` (Customers are not authorized to create quotes).
   * Action: Request `POST /api/v1/quotes` from `ops_client`.
   * Assertion: `status_code == 201` (Operations is authorized).

3. **Horizontal Tenant Isolation (`test_tenant_isolation`)**
   * Action: Access Property belonging to Customer A (`GET /api/v1/properties/{prop_a_id}`) using `customer_client_b`.
   * Assertion: `status_code == 403` (or `404`) to prevent horizontal data leaks.
   * Action: Access Property belonging to Customer A using `customer_client_a` or `ops_client`.
   * Assertion: `status_code == 200` (Success).

### 5.2. Task Unit Tests Blueprint (`test_tasks.py`)

#### A. Setup & Fixtures
Celery is configured in "eager" mode (`task_always_eager = True`) so that tasks execute synchronously on the test runner thread. We override Redis dependencies to use a mock pipeline or local dictionary.

#### B. Test Cases Matrix

1. **Inbound Email Processing (`test_email_processing_task`)**
   * Pre-requisites: Seed `EmailMessage` with status `pending` and body "I need to cancel my service, it is terrible".
   * Action: Run `process_incoming_email(email_id)`.
   * Assertions:
     * `EmailMessage` status is updated to `"processed"`.
     * `EmailMessage.intent` is `"escalate"`.
     * `EmailMessage.sentiment` is `"negative"`.
     * A new `Escalation` record is created in the database linked to the email.

2. **Completed Job Invoicing (`test_job_invoicing_task`)**
   * Pre-requisites: Seed a `Job` with status `"completed"` and an associated `Quote` of amount `250.00`.
   * Action: Run `generate_invoice(job_id)`.
   * Assertions:
     * A new `Invoice` is created for the job's customer.
     * `Invoice.amount == 250.00`.
     * `Invoice.status == "unpaid"`.
     * A payment reminder is correctly scheduled (verifying with Celery's mock broker queue or task execution list).

3. **Weekly operations report beat (`test_weekly_operations_report`)**
   * Pre-requisites: Seed 2 completed jobs, 3 accepted quotes, and 1 paid invoice of amount `500.00` in the last week.
   * Action: Run `generate_weekly_report()`.
   * Assertions:
     * Returns report summary containing "Jobs Completed: 2".
     * Contains "Quotes Accepted: 3".
     * Contains "Invoices Paid: 1 (Total Revenue: $500.00)".
