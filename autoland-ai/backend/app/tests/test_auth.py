import pytest
import pytest_asyncio
from httpx import AsyncClient
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession
from typing import AsyncGenerator
import uuid

from app.main import app
from app.core.security import get_password_hash, create_access_token
from app.db.models import User
from app.db.session import SessionLocal
from app.api.deps import get_redis_client

# Mock redis classes for rate limiter testing
class MockRedisPipeline:
    def __init__(self, limit: int):
        self.limit = limit
        self.call_count = 0
    
    async def incr(self, key):
        self.call_count += 1
    
    async def ttl(self, key):
        return 60
        
    async def execute(self):
        return [self.call_count, 60]

    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc_val, exc_tb):
        pass


class MockRedis:
    def __init__(self, limit: int = 5):
        self.pipeline_instance = MockRedisPipeline(limit)
        
    def pipeline(self, transaction=True):
        return self.pipeline_instance
        
    async def expire(self, key, seconds):
        pass


@pytest_asyncio.fixture
async def db_session() -> AsyncGenerator[AsyncSession, None]:
    async with SessionLocal() as session:
        # Pre-test cleanup
        await session.execute(delete(User).where(User.email.like("%@autoland.ai")))
        await session.commit()
        
        yield session
        
        # Post-test cleanup
        await session.execute(delete(User).where(User.email.like("%@autoland.ai")))
        await session.commit()


@pytest.mark.asyncio
async def test_login_success(async_client: AsyncClient, db_session: AsyncSession):
    # 1. Seed user in db
    email = "admin@autoland.ai"
    password = "adminpassword"
    hashed = get_password_hash(password)
    
    user = User(email=email, hashed_password=hashed, role="admin", is_active=True)
    db_session.add(user)
    await db_session.commit()
    
    # 2. Mock redis for rate limiting
    app.dependency_overrides[get_redis_client] = lambda: MockRedis(limit=10)
    
    # 3. Call form login (OAuth2 password flow expects username and password fields)
    response = await async_client.post(
        "/api/v1/auth/login",
        data={"username": email, "password": password}
    )
    
    assert response.status_code == 200
    data = response.json()
    assert "access_token" in data
    assert data["token_type"] == "bearer"
    
    # 4. Call JSON login
    response_json = await async_client.post(
        "/api/v1/auth/login/json",
        json={"email": email, "password": password}
    )
    
    assert response_json.status_code == 200
    data_json = response_json.json()
    assert "access_token" in data_json
    assert data_json["token_type"] == "bearer"
    
    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_login_invalid_password(async_client: AsyncClient, db_session: AsyncSession):
    email = "test@autoland.ai"
    password = "correct_password"
    hashed = get_password_hash(password)
    
    user = User(email=email, hashed_password=hashed, role="customer", is_active=True)
    db_session.add(user)
    await db_session.commit()
    
    app.dependency_overrides[get_redis_client] = lambda: MockRedis(limit=10)
    
    response = await async_client.post(
        "/api/v1/auth/login",
        data={"username": email, "password": "wrong_password"}
    )
    
    assert response.status_code == 400
    assert response.json()["detail"] == "Incorrect email or password"
    
    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_read_user_me_valid_token(async_client: AsyncClient, db_session: AsyncSession):
    # 1. Seed user
    email = "me@autoland.ai"
    user = User(email=email, hashed_password=get_password_hash("pass"), role="customer", is_active=True)
    db_session.add(user)
    await db_session.commit()
    
    # 2. Generate token
    token = create_access_token(subject=str(user.id))
    headers = {"Authorization": f"Bearer {token}"}
    
    # 3. Request /me
    response = await async_client.get("/api/v1/auth/me", headers=headers)
    assert response.status_code == 200
    data = response.json()
    assert data["email"] == email
    assert data["role"] == "customer"
    assert data["is_active"] is True


@pytest.mark.asyncio
async def test_read_user_me_invalid_token(async_client: AsyncClient):
    headers = {"Authorization": "Bearer invalidtoken"}
    response = await async_client.get("/api/v1/auth/me", headers=headers)
    assert response.status_code == 401
    assert response.json()["detail"] == "Could not validate credentials"


@pytest.mark.asyncio
async def test_rbac_rules(async_client: AsyncClient, db_session: AsyncSession):
    # Seed admin, operations, and customer users
    admin_user = User(email="admin_user@autoland.ai", hashed_password=get_password_hash("pass"), role="admin", is_active=True)
    ops_user = User(email="ops_user@autoland.ai", hashed_password=get_password_hash("pass"), role="operations", is_active=True)
    cust_user = User(email="cust_user@autoland.ai", hashed_password=get_password_hash("pass"), role="customer", is_active=True)
    
    db_session.add_all([admin_user, ops_user, cust_user])
    await db_session.commit()
    
    admin_token = create_access_token(subject=str(admin_user.id))
    ops_token = create_access_token(subject=str(ops_user.id))
    cust_token = create_access_token(subject=str(cust_user.id))
    
    admin_headers = {"Authorization": f"Bearer {admin_token}"}
    ops_headers = {"Authorization": f"Bearer {ops_token}"}
    cust_headers = {"Authorization": f"Bearer {cust_token}"}
    
    # Test admin-only route
    # Admin accesses admin-only -> 200 OK
    res1 = await async_client.get("/api/v1/auth/admin-only", headers=admin_headers)
    assert res1.status_code == 200
    
    # Operations accesses admin-only -> 403 Forbidden
    res2 = await async_client.get("/api/v1/auth/admin-only", headers=ops_headers)
    assert res2.status_code == 403
    
    # Customer accesses admin-only -> 403 Forbidden
    res3 = await async_client.get("/api/v1/auth/admin-only", headers=cust_headers)
    assert res3.status_code == 403
    
    # Test operations-only route
    # Admin accesses operations-only -> 200 OK
    res4 = await async_client.get("/api/v1/auth/operations-only", headers=admin_headers)
    assert res4.status_code == 200
    
    # Operations accesses operations-only -> 200 OK
    res5 = await async_client.get("/api/v1/auth/operations-only", headers=ops_headers)
    assert res5.status_code == 200
    
    # Customer accesses operations-only -> 403 Forbidden
    res6 = await async_client.get("/api/v1/auth/operations-only", headers=cust_headers)
    assert res6.status_code == 403


@pytest.mark.asyncio
async def test_rate_limiting_triggered(async_client: AsyncClient):
    # Override Redis dependency with a client returning exceeded counts
    mock_redis = MockRedis(limit=10)
    mock_redis.pipeline_instance.call_count = 11  # simulate limit exceeded
    app.dependency_overrides[get_redis_client] = lambda: mock_redis
    
    response = await async_client.post(
        "/api/v1/auth/login",
        data={"username": "any@autoland.ai", "password": "any"}
    )
    
    # Should yield 429 Too Many Requests
    assert response.status_code == 429
    data = response.json()
    assert data["detail"]["error"] == "Too Many Requests"
    assert "Rate limit exceeded" in data["detail"]["message"]
    assert "Retry-After" in response.headers
    
    app.dependency_overrides.clear()
