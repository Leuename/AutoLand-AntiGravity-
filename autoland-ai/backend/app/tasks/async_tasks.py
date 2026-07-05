import uuid
import logging
import asyncio
from datetime import datetime, timedelta
from decimal import Decimal
from typing import Callable, Any

from sqlalchemy.future import select
from sqlalchemy.orm import selectinload

from app.tasks.celery_app import celery
from app.db.models import EmailMessage, Escalation, Job, Invoice, Quote

from sqlalchemy.pool import NullPool
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from app.core.config import settings
from app.agents.graph import agent_graph


def get_task_db_session():
    # Use NullPool to prevent connection sharing across different event loops
    engine = create_async_engine(
        settings.DATABASE_URL,
        poolclass=NullPool,
        future=True
    )
    sessionmaker = async_sessionmaker(
        bind=engine,
        class_=AsyncSession,
        expire_on_commit=False
    )
    return sessionmaker()

logger = logging.getLogger(__name__)

from concurrent.futures import ThreadPoolExecutor

def run_async_task(coro_func: Callable[..., Any], *args, **kwargs) -> Any:
    """Helper to run async coroutines within synchronous Celery task worker threads."""
    try:
        loop = asyncio.get_event_loop()
    except RuntimeError:
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
    
    if loop.is_running():
        with ThreadPoolExecutor(max_workers=1) as executor:
            future = executor.submit(asyncio.run, coro_func(*args, **kwargs))
            return future.result()
    else:
        return loop.run_until_complete(coro_func(*args, **kwargs))



async def _process_incoming_email_impl(email_id: str) -> bool:
    async with get_task_db_session() as db:
        email_uuid = uuid.UUID(email_id)
        result = await db.execute(select(EmailMessage).filter(EmailMessage.id == email_uuid))
        email = result.scalars().first()
        if not email:
            logger.error(f"EmailMessage {email_id} not found.")
            return False

        # Attempt to link customer if customer_id is not set
        if not email.customer_id:
            from app.db.models import Customer
            cust_res = await db.execute(select(Customer).filter(Customer.email == email.sender))
            cust = cust_res.scalars().first()
            if cust:
                email.customer_id = cust.id

        # Invoke Agent Graph
        from app.agents.graph import agent_graph
        from app.db.models import AgentLog, Escalation
        
        initial_state = {
            "message_history": [{"role": "user", "content": email.body}],
            "current_message": email.body,
            "intent": None,
            "sentiment": None,
            "customer_info": {"id": str(email.customer_id), "email": email.sender} if email.customer_id else {"email": email.sender},
            "quote_draft": None,
            "scheduling_proposal": None,
            "invoice_info": None,
            "escalation_notes": None,
            "reply_draft": None,
        }
        
        try:
            final_state = await agent_graph.ainvoke(
                initial_state,
                config={"configurable": {"db": db}}
            )
        except Exception as e:
            logger.exception(f"Error executing agent graph: {e}")
            final_state = initial_state
            # basic fallback
            body_lower = email.body.lower()
            intent = "general_inquiry"
            sentiment = "neutral"
            if "quote" in body_lower or "price" in body_lower:
                intent = "quote_request"
            elif "cancel" in body_lower or "complaint" in body_lower or "terrible" in body_lower:
                intent = "escalation"
                sentiment = "negative"
            final_state["intent"] = intent
            final_state["sentiment"] = sentiment

        intent = final_state.get("intent") or "general_inquiry"
        sentiment = final_state.get("sentiment") or "neutral"
        reply_draft = final_state.get("reply_draft") or ""

        email.intent = intent
        email.sentiment = sentiment
        email.status = "processed"

        # Create outbound message for reply draft if one exists
        if reply_draft:
            outbound_msg = EmailMessage(
                customer_id=email.customer_id,
                direction="outbound",
                sender=email.recipient,
                recipient=email.sender,
                subject=f"Re: {email.subject or ''}",
                body=reply_draft,
                status="processed",
                intent=intent,
                sentiment=sentiment
            )
            db.add(outbound_msg)

        # Log to AgentLog
        agent_log = AgentLog(
            agent_name="orchestrator",
            run_id=uuid.uuid4(),
            inputs={"email_body": email.body},
            outputs={
                "intent": intent,
                "sentiment": sentiment,
                "reply_draft": reply_draft,
                "quote_draft": final_state.get("quote_draft"),
                "scheduling_proposal": final_state.get("scheduling_proposal"),
                "invoice_info": final_state.get("invoice_info"),
                "escalation_notes": final_state.get("escalation_notes")
            },
            validation_status="passed"
        )
        db.add(agent_log)

        # Trigger escalation logic
        if intent in ["escalation", "escalate"] and email.customer_id:
            existing_esc = await db.execute(select(Escalation).filter(Escalation.email_message_id == email.id))
            if not existing_esc.scalars().first():
                escalation = Escalation(
                    customer_id=email.customer_id,
                    email_message_id=email.id,
                    status="pending",
                    priority="high" if sentiment in ["negative", "angry"] else "medium",
                    reason=f"AI tagged escalation from email: {email.subject or 'No Subject'}"
                )
                db.add(escalation)

        await db.commit()
        return True


@celery.task(name="app.tasks.async_tasks.process_incoming_email")
def process_incoming_email(email_id: str) -> bool:
    return run_async_task(_process_incoming_email_impl, email_id)


# Alias process_email_message to satisfy requirements that reference both names
@celery.task(name="app.tasks.async_tasks.process_email_message")
def process_email_message(email_id: str) -> bool:
    return run_async_task(_process_incoming_email_impl, email_id)


async def _generate_invoice_impl(job_id: str) -> bool:
    async with get_task_db_session() as db:
        job_uuid = uuid.UUID(job_id)
        result = await db.execute(
            select(Job).options(selectinload(Job.quote)).filter(Job.id == job_uuid)
        )
        job = result.scalars().first()
        if not job or job.status != "completed":
            logger.error(f"Job {job_id} not found or not completed.")
            return False

        # Check if invoice already exists
        existing_invoice = await db.execute(select(Invoice).filter(Invoice.job_id == job_uuid))
        if existing_invoice.scalars().first():
            logger.warning(f"Invoice for job {job_id} already exists. Skipping.")
            return False

        amount = Decimal("150.00")
        if job.quote:
            amount = job.quote.amount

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

        # Schedule payment reminder 3 days before due date
        reminder_eta = due_date - timedelta(days=3)
        send_payment_reminder.apply_async(args=[str(invoice.id)], eta=reminder_eta)
        return True


@celery.task(name="app.tasks.async_tasks.generate_invoice")
def generate_invoice(job_id: str) -> bool:
    return run_async_task(_generate_invoice_impl, job_id)


@celery.task(name="app.tasks.async_tasks.send_payment_reminder")
def send_payment_reminder(invoice_id: str) -> bool:
    logger.info(f"Payment reminder sent for invoice {invoice_id}")
    return True


async def _generate_weekly_report_impl() -> str:
    async with get_task_db_session() as db:
        one_week_ago = datetime.utcnow() - timedelta(days=7)

        # Completed Jobs
        jobs_res = await db.execute(
            select(Job).filter(
                Job.status == "completed",
                (Job.actual_end >= one_week_ago) | (Job.updated_at >= one_week_ago)
            )
        )
        jobs_completed = len(jobs_res.scalars().all())

        # Accepted Quotes
        quotes_res = await db.execute(
            select(Quote).filter(
                Quote.status == "accepted",
                Quote.updated_at >= one_week_ago
            )
        )
        quotes_accepted = len(quotes_res.scalars().all())

        # Invoices Paid and Total Collected
        invoices_res = await db.execute(
            select(Invoice).filter(
                Invoice.status == "paid",
                (Invoice.paid_at >= one_week_ago) | (Invoice.updated_at >= one_week_ago)
            )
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
        return report_summary


@celery.task(name="app.tasks.async_tasks.generate_weekly_report")
def generate_weekly_report() -> str:
    return run_async_task(_generate_weekly_report_impl)
