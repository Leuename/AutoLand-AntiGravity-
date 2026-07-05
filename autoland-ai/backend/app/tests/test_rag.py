import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession
from unittest.mock import patch, MagicMock, AsyncMock

from app.core.security import get_password_hash, create_access_token
from app.db.models import User, Document, Escalation, Invoice, Job, Quote, Property, EmailMessage, Customer
from app.db.session import SessionLocal
from sqlalchemy import delete
from typing import AsyncGenerator
import pytest_asyncio

# Mock embedding returned by OpenAI (1536 dimensions)
MOCK_EMBEDDING = [0.1] * 1536

@pytest_asyncio.fixture
async def db_session() -> AsyncGenerator[AsyncSession, None]:
    async with SessionLocal() as session:
        # Pre-test cleanup
        await session.execute(delete(Document))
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
        await session.execute(delete(Document))
        await session.execute(delete(Escalation))
        await session.execute(delete(Invoice))
        await session.execute(delete(Job))
        await session.execute(delete(Quote))
        await session.execute(delete(Property))
        await session.execute(delete(EmailMessage))
        await session.execute(delete(Customer))
        await session.execute(delete(User))
        await session.commit()

@pytest.fixture
def mock_openai(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "dummy_api_key")
    with patch("app.agents.rag.OpenAIEmbeddings.aembed_query") as mock_embed, \
         patch("app.agents.rag.ChatOpenAI.ainvoke") as mock_chat:
        mock_embed.return_value = MOCK_EMBEDDING
        
        mock_response = MagicMock()
        mock_response.content = "This is a mocked response."
        mock_chat.return_value = mock_response
        
        yield mock_embed, mock_chat

@pytest.mark.asyncio
async def test_create_document(async_client: AsyncClient, db_session: AsyncSession, mock_openai):
    # 1. Seed admin user for authorization
    admin_user = User(
        email="admin_rag@autoland.ai",
        hashed_password=get_password_hash("pass"),
        role="admin",
        is_active=True
    )
    db_session.add(admin_user)
    await db_session.commit()

    admin_token = create_access_token(subject=str(admin_user.id))
    headers = {"Authorization": f"Bearer {admin_token}"}

    # 2. Create document
    response = await async_client.post(
        "/api/v1/documents/",
        headers=headers,
        json={
            "title": "Test Document",
            "content": "This is a test document for RAG.",
            "metadata_json": {"source": "test"}
        }
    )
    assert response.status_code == 201
    data = response.json()
    assert data["title"] == "Test Document"
    assert "id" in data

@pytest.mark.asyncio
async def test_chat_endpoint(async_client: AsyncClient, db_session: AsyncSession, mock_openai):
    # Seed a standard customer user to use the chat
    customer_user = User(
        email="customer_rag@autoland.ai",
        hashed_password=get_password_hash("pass"),
        role="customer",
        is_active=True
    )
    db_session.add(customer_user)
    await db_session.commit()

    customer_token = create_access_token(subject=str(customer_user.id))
    headers = {"Authorization": f"Bearer {customer_token}"}

    # Query the RAG chat
    with patch("app.api.endpoints.chat.rag_query") as mock_rag_query:
        mock_ainvoke = AsyncMock()
        mock_ainvoke.return_value = {
            "answer": "This is a mocked RAG answer.",
            "sources": ["source1", "source2"],
            "confidence": 0.95,
            "iterations": 1
        }
        mock_rag_query.ainvoke = mock_ainvoke
        
        response = await async_client.post(
            "/api/v1/chat/",
            headers=headers,
            json={
                "message": "What is the test document about?",
                "history": []
            }
        )
        assert response.status_code == 200
        data = response.json()
        assert data["message"] == "This is a mocked RAG answer."
        assert "sources" in data
        assert isinstance(data["sources"], list)
        assert data["confidence"] == 0.95
        assert data["iterations"] == 1
