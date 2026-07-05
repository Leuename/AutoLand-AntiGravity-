import pytest
import pytest_asyncio
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession
from typing import AsyncGenerator
import uuid
from datetime import datetime, timedelta
from decimal import Decimal

from app.tasks.celery_app import celery
from app.tasks.async_tasks import process_incoming_email, generate_invoice, generate_weekly_report
from app.db.models import User, Customer, Property, Quote, Job, Invoice, EmailMessage, Escalation
from app.db.session import SessionLocal

# Configure Celery in eager mode for testing
celery.conf.task_always_eager = True

@pytest_asyncio.fixture
async def db_session() -> AsyncGenerator[AsyncSession, None]:
    async with SessionLocal() as session:
        # Pre-test cleanup
        await session.execute(delete(Escalation))
        await session.execute(delete(Invoice))
        await session.execute(delete(Job))
        await session.execute(delete(Quote))
        await session.execute(delete(Property))
        await session.execute(delete(EmailMessage))
        await session.execute(delete(Customer))
        await session.execute(delete(User))
        await session.commit()
        
        yield session
        
        # Post-test cleanup
        await session.execute(delete(Escalation))
        await session.execute(delete(Invoice))
        await session.execute(delete(Job))
        await session.execute(delete(Quote))
        await session.execute(delete(Property))
        await session.execute(delete(EmailMessage))
        await session.execute(delete(Customer))
        await session.execute(delete(User))
        await session.commit()


@pytest.mark.asyncio
async def test_email_processing_task(db_session: AsyncSession):
    # 1. Seed customer profile
    cust = Customer(
        first_name="Alice",
        last_name="Tester",
        phone="555-1234",
        email="alice@example.com"
    )
    db_session.add(cust)
    await db_session.commit()

    # 2. Seed EmailMessage with negative cancel request
    email_msg = EmailMessage(
        customer_id=cust.id,
        direction="inbound",
        sender="alice@example.com",
        recipient="support@autoland.ai",
        subject="Cancel service",
        body="I want to cancel my service, it is terrible.",
        status="pending"
    )
    db_session.add(email_msg)
    await db_session.commit()
    # 3. Trigger celery task synchronously (due to task_always_eager = True)
    from unittest.mock import patch
    with patch("langgraph.graph.state.CompiledStateGraph.ainvoke") as mock_ainvoke:
        mock_ainvoke.return_value = {
            "intent": "escalation",
            "sentiment": "negative",
            "reply_draft": "We are escalating this to our manager.",
            "customer_info": {"id": str(cust.id), "email": "alice@example.com"}
        }
        process_incoming_email.delay(str(email_msg.id))

    # 4. Refresh database and assert changes
    await db_session.refresh(email_msg)
    assert email_msg.status == "processed"
    assert email_msg.intent == "escalation"
    assert email_msg.sentiment == "negative"

    # Verify escalation was created
    from sqlalchemy.future import select
    res = await db_session.execute(
        select(Escalation).filter(Escalation.email_message_id == email_msg.id)
    )
    escalation = res.scalars().first()
    assert escalation is not None
    assert escalation.status == "pending"
    assert escalation.priority == "high"
    assert "tagged escalation" in escalation.reason


@pytest.mark.asyncio
async def test_job_invoicing_task(db_session: AsyncSession):
    # 1. Seed customer, property, quote, and job
    cust = Customer(
        first_name="Bob",
        last_name="Builder",
        phone="555-9876",
        email="bob@example.com"
    )
    db_session.add(cust)
    await db_session.commit()

    prop = Property(
        customer_id=cust.id,
        address="456 Oak Lane",
        city="Detroit",
        state="MI",
        zip_code="48202",
        size_sqft=2000.0,
        property_type="residential"
    )
    db_session.add(prop)
    await db_session.commit()

    quote = Quote(
        customer_id=cust.id,
        property_id=prop.id,
        status="accepted",
        amount=Decimal("250.00"),
        description="Lawn Mowing"
    )
    db_session.add(quote)
    await db_session.commit()

    job = Job(
        customer_id=cust.id,
        property_id=prop.id,
        quote_id=quote.id,
        status="completed",
        scheduled_start=datetime.utcnow() - timedelta(hours=2),
        scheduled_end=datetime.utcnow() - timedelta(hours=1),
        actual_start=datetime.utcnow() - timedelta(hours=2),
        actual_end=datetime.utcnow() - timedelta(hours=1),
        description="Lawn Mowing Job"
    )
    db_session.add(job)
    await db_session.commit()

    # 2. Trigger Celery invoicing task
    generate_invoice.delay(str(job.id))

    # 3. Assert invoice was created
    from sqlalchemy.future import select
    res = await db_session.execute(
        select(Invoice).filter(Invoice.job_id == job.id)
    )
    invoice = res.scalars().first()
    assert invoice is not None
    assert invoice.amount == Decimal("250.00")
    assert invoice.status == "unpaid"


@pytest.mark.asyncio
async def test_weekly_operations_report(db_session: AsyncSession):
    # 1. Seed metrics:
    # 2 completed jobs, 3 accepted quotes, and 1 paid invoice of amount 500.00
    cust = Customer(
        first_name="Charlie",
        last_name="Brown",
        phone="555-1111",
        email="charlie@example.com"
    )
    db_session.add(cust)
    await db_session.commit()

    prop = Property(
        customer_id=cust.id,
        address="789 Pine Ave",
        size_sqft=3000.0,
        property_type="commercial"
    )
    db_session.add(prop)
    await db_session.commit()

    # Seed 3 accepted quotes
    for i in range(3):
        quote = Quote(
            customer_id=cust.id,
            property_id=prop.id,
            status="accepted",
            amount=Decimal("200.00"),
            description=f"Quote {i}",
            updated_at=datetime.utcnow()
        )
        db_session.add(quote)

    # Seed 2 completed jobs
    for i in range(2):
        job = Job(
            customer_id=cust.id,
            property_id=prop.id,
            status="completed",
            actual_end=datetime.utcnow(),
            updated_at=datetime.utcnow()
        )
        db_session.add(job)

    # Seed 1 paid invoice of amount 500.00
    invoice = Invoice(
        customer_id=cust.id,
        status="paid",
        amount=Decimal("500.00"),
        due_date=datetime.utcnow() + timedelta(days=10),
        paid_at=datetime.utcnow(),
        updated_at=datetime.utcnow()
    )
    db_session.add(invoice)
    await db_session.commit()

    # 2. Run weekly report task synchronously
    report = generate_weekly_report()

    # 3. Assertions
    assert "Jobs Completed: 2" in report
    assert "Quotes Accepted: 3" in report
    assert "Invoices Paid: 1" in report
    assert "Total Revenue: $500.00" in report
