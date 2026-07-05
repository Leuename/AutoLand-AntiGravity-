import pytest
import pytest_asyncio
from httpx import AsyncClient
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession
from typing import AsyncGenerator
import uuid

from app.main import app
from app.core.security import get_password_hash, create_access_token
from app.db.models import User, Customer, Property, Quote, Job, Invoice, EmailMessage, Escalation
from app.db.session import SessionLocal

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
async def test_customer_pagination(async_client: AsyncClient, db_session: AsyncSession):
    # 1. Seed operations user for authorization
    ops_user = User(
        email="ops_pag@autoland.ai",
        hashed_password=get_password_hash("pass"),
        role="operations",
        is_active=True
    )
    db_session.add(ops_user)
    await db_session.commit()

    ops_token = create_access_token(subject=str(ops_user.id))
    headers = {"Authorization": f"Bearer {ops_token}"}

    # 2. Seed 15 customers
    customers = []
    for i in range(15):
        cust = Customer(
            first_name=f"First{i}",
            last_name=f"Last{i}",
            phone=f"12345678{i:02d}",
            email=f"cust{i}@autoland.ai"
        )
        db_session.add(cust)
        customers.append(cust)
    await db_session.commit()

    # 3. Request page 2, size 5
    response = await async_client.get("/api/v1/customers/?page=2&size=5", headers=headers)
    assert response.status_code == 200
    data = response.json()
    assert data["total"] == 15
    assert data["page"] == 2
    assert data["size"] == 5
    assert len(data["items"]) == 5


@pytest.mark.asyncio
async def test_rbac_restrictions(async_client: AsyncClient, db_session: AsyncSession):
    # 1. Seed users
    ops_user = User(email="ops_rbac@autoland.ai", hashed_password=get_password_hash("pass"), role="operations", is_active=True)
    cust_user = User(email="cust_rbac@autoland.ai", hashed_password=get_password_hash("pass"), role="customer", is_active=True)
    db_session.add_all([ops_user, cust_user])
    await db_session.commit()

    cust_profile = Customer(first_name="Cust", last_name="Rbac", email="cust_rbac@autoland.ai", user_id=cust_user.id)
    db_session.add(cust_profile)
    await db_session.commit()

    prop = Property(
        customer_id=cust_profile.id,
        address="123 Main St",
        city="Detroit",
        state="MI",
        zip_code="48201",
        size_sqft=1000.0,
        property_type="residential"
    )
    db_session.add(prop)
    await db_session.commit()

    ops_token = create_access_token(subject=str(ops_user.id))
    cust_token = create_access_token(subject=str(cust_user.id))

    ops_headers = {"Authorization": f"Bearer {ops_token}"}
    cust_headers = {"Authorization": f"Bearer {cust_token}"}

    # 2. Customer creates quote -> 403 Forbidden
    payload = {
        "customer_id": str(cust_profile.id),
        "property_id": str(prop.id),
        "amount": 250.00,
        "description": "Test Quote",
        "status": "draft"
    }
    res1 = await async_client.post("/api/v1/quotes/", json=payload, headers=cust_headers)
    assert res1.status_code == 403

    # 3. Operations creates quote -> 201 Created
    res2 = await async_client.post("/api/v1/quotes/", json=payload, headers=ops_headers)
    assert res2.status_code == 201
    quote_data = res2.json()
    assert quote_data["status"] == "draft"


@pytest.mark.asyncio
async def test_tenant_isolation(async_client: AsyncClient, db_session: AsyncSession):
    # 1. Seed two customers and their users
    user_a = User(email="usera@autoland.ai", hashed_password=get_password_hash("pass"), role="customer", is_active=True)
    user_b = User(email="userb@autoland.ai", hashed_password=get_password_hash("pass"), role="customer", is_active=True)
    db_session.add_all([user_a, user_b])
    await db_session.commit()

    cust_a = Customer(first_name="Cust", last_name="A", email="usera@autoland.ai", user_id=user_a.id)
    cust_b = Customer(first_name="Cust", last_name="B", email="userb@autoland.ai", user_id=user_b.id)
    db_session.add_all([cust_a, cust_b])
    await db_session.commit()

    prop_a = Property(
        customer_id=cust_a.id,
        address="123 Customer A Rd",
        city="Detroit",
        state="MI",
        zip_code="48201",
        size_sqft=1500.0,
        property_type="residential"
    )
    db_session.add(prop_a)
    await db_session.commit()

    token_a = create_access_token(subject=str(user_a.id))
    token_b = create_access_token(subject=str(user_b.id))

    headers_a = {"Authorization": f"Bearer {token_a}"}
    headers_b = {"Authorization": f"Bearer {token_b}"}

    # 2. Customer B requests Property A -> 403 Forbidden
    res1 = await async_client.get(f"/api/v1/properties/{prop_a.id}", headers=headers_b)
    assert res1.status_code == 403

    # 3. Customer A requests Property A -> 200 OK
    res2 = await async_client.get(f"/api/v1/properties/{prop_a.id}", headers=headers_a)
    assert res2.status_code == 200
    assert res2.json()["address"] == "123 Customer A Rd"
