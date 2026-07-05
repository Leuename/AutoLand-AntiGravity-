import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession
from app.db.models import Document

@pytest.mark.asyncio
async def test_determinism_same_request_same_output(async_client: AsyncClient, db_session: AsyncSession, auth_headers, mock_openai_e2e):
    # Seed a couple of documents so there is something to retrieve
    doc1 = Document(title="Doc 1", content="GreenFlow refund policy states 100% refund.", embedding=[0.0]*1536, metadata_json={"source": "doc1"})
    doc2 = Document(title="Doc 2", content="Other unrelated info.", embedding=[0.0]*1536, metadata_json={"source": "doc2"})
    db_session.add(doc1)
    db_session.add(doc2)
    await db_session.commit()
    
    req = {
        "message": "What is GreenFlow's refund policy?",
        "history": []
    }
    
    res1 = await async_client.post("/api/v1/chat/", headers=auth_headers, json=req)
    res2 = await async_client.post("/api/v1/chat/", headers=auth_headers, json=req)
    
    assert res1.status_code == 200
    assert res2.status_code == 200
    
    data1 = res1.json()
    data2 = res2.json()
    
    # 1. Same query returns same retrieval decision (iterations)
    assert data1["iterations"] == data2["iterations"]
    
    # 2. Same query returns same top-k document IDs
    assert data1["sources"] == data2["sources"]
    
    # And same exact answer and confidence
    assert data1["message"] == data2["message"]
    assert data1["confidence"] == data2["confidence"]
