import asyncio
import sys
import os
import uuid
import random
from datetime import datetime, timedelta, timezone

# Add backend to path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from sqlalchemy import text
from app.db.session import SessionLocal, engine
from app.db.models import (
    User, Customer, Property, Job, Quote, Invoice, EmailMessage, Escalation
)

def get_random_date(start_days_ago, end_days_ago=0):
    now = datetime.now(timezone.utc)
    start = now - timedelta(days=start_days_ago)
    end = now - timedelta(days=end_days_ago)
    diff = end - start
    random_days = random.random() * diff.days
    return start + timedelta(days=random_days)

async def seed():
    print("Starting data seeding process...")
    async with SessionLocal() as session:
        # TRUNCATE tables safely
        print("Cleaning up old data...")
        await session.execute(text("TRUNCATE TABLE users CASCADE;"))
        await session.commit()
        
        # 1. Users
        print("Seeding Users...")
        admin = User(
            id=uuid.uuid4(),
            email="admin@autoland.ai",
            hashed_password="hashed_pass_placeholder",
            role="admin",
            is_active=True
        )
        session.add(admin)
        await session.commit()

        # 2. Customers
        print("Seeding Customers (500 records)...")
        customers = []
        for i in range(500):
            c = Customer(
                id=uuid.uuid4(),
                first_name=f"FirstName{i}",
                last_name=f"LastName{i}",
                phone=f"555-{random.randint(1000, 9999)}",
                email=f"customer{i}@example.com"
            )
            customers.append(c)
        session.add_all(customers)
        await session.commit()

        # 3. Properties
        print("Seeding Properties (600 records)...")
        properties = []
        for i in range(600):
            cust = random.choice(customers)
            p = Property(
                id=uuid.uuid4(),
                customer_id=cust.id,
                address=f"{random.randint(100, 9999)} Main St",
                city="Seattle",
                state="WA",
                zip_code="98101",
                size_sqft=random.uniform(1000, 10000),
                property_type=random.choice(["residential", "commercial"])
            )
            properties.append(p)
        session.add_all(properties)
        await session.commit()

        # 4. Quotes (200 records)
        print("Seeding Quotes (200 records)...")
        quotes = []
        for i in range(200):
            prop = random.choice(properties)
            q = Quote(
                id=uuid.uuid4(),
                customer_id=prop.customer_id,
                property_id=prop.id,
                status=random.choice(["draft", "sent", "accepted", "rejected"]),
                amount=random.randint(100, 5000),
                description="Lawn care service quote"
            )
            quotes.append(q)
        session.add_all(quotes)
        await session.commit()

        # 5. Jobs (3000 records)
        print("Seeding Jobs (3000 records)...")
        jobs = []
        for i in range(3000):
            prop = random.choice(properties)
            status = random.choice(["scheduled", "in_progress", "completed", "cancelled"])
            scheduled_start = get_random_date(30, -30)
            j = Job(
                id=uuid.uuid4(),
                customer_id=prop.customer_id,
                property_id=prop.id,
                status=status,
                scheduled_start=scheduled_start,
                scheduled_end=scheduled_start + timedelta(hours=random.randint(1, 8)),
                description=random.choice(["Mowing", "Pruning", "Cleanup", "Planting"])
            )
            jobs.append(j)
            # Add in chunks to prevent memory issues
            if len(jobs) >= 1000:
                session.add_all(jobs)
                await session.commit()
                jobs = []
        if jobs:
            session.add_all(jobs)
            await session.commit()

        # 6. Invoices (500 records)
        print("Seeding Invoices (500 records)...")
        invoices = []
        for i in range(500):
            prop = random.choice(properties)
            inv = Invoice(
                id=uuid.uuid4(),
                customer_id=prop.customer_id,
                status=random.choice(["unpaid", "paid", "overdue"]),
                amount=random.randint(100, 2000),
                due_date=get_random_date(0, -30)
            )
            invoices.append(inv)
        session.add_all(invoices)
        await session.commit()

        # 7. Emails and Escalations (200 records total)
        print("Seeding Emails & Escalations (200 records)...")
        emails = []
        for i in range(150):
            cust = random.choice(customers)
            em = EmailMessage(
                id=uuid.uuid4(),
                customer_id=cust.id,
                direction="inbound",
                sender=cust.email,
                recipient="support@autoland.ai",
                subject="Question about service",
                body="I would like to know if you can trim my hedges?",
                intent=random.choice(["QUOTE", "INQUIRY", "COMPLAINT"]),
                status="processed"
            )
            emails.append(em)
        session.add_all(emails)
        await session.commit()

        escalations = []
        for i in range(50):
            em = random.choice(emails)
            esc = Escalation(
                id=uuid.uuid4(),
                customer_id=em.customer_id,
                email_message_id=em.id,
                status=random.choice(["pending", "in_progress", "resolved"]),
                priority=random.choice(["high", "urgent"]),
                reason="Customer complained about property damage"
            )
            escalations.append(esc)
        session.add_all(escalations)
        await session.commit()

        print("Data seeding completed successfully! ~5000 records created.")

if __name__ == "__main__":
    asyncio.run(seed())
