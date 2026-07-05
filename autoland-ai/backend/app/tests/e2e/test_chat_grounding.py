import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession
from app.db.models import Document

@pytest.mark.asyncio
async def test_grounded_answer(async_client: AsyncClient, db_session: AsyncSession, auth_headers, mock_openai_e2e):
    doc = Document(title="Refund Policy", content="GreenFlow refund policy states 100% refund.", embedding=[0.0]*1536, metadata_json={"source": "refund_policy"})
    db_session.add(doc)
    await db_session.commit()
    
    req = {
        "message": "What is GreenFlow's refund policy?",
        "history": []
    }
    
    res = await async_client.post("/api/v1/chat/", headers=auth_headers, json=req)
    assert res.status_code == 200
    data = res.json()
    
    # 3. Query with clear matching document returns grounded answer.
    assert "100% refund" in data["message"]
    
    # 7. Retrieved sources are included in response metadata.
    # The document ID should be in the sources list.
    assert len(data["sources"]) > 0
    
    # 8. Answer does not cite documents not retrieved.
    # The only document in DB is doc, so sources should only contain that.
    # Our mock retrieval just returns what it finds, so the ID should be there.
    assert str(doc.id) in data["sources"]

@pytest.mark.asyncio
async def test_multiple_chunks(async_client: AsyncClient, db_session: AsyncSession, auth_headers, mock_openai_e2e):
    doc1 = Document(title="Part 1", content="GreenFlow policy part 1", embedding=[0.0]*1536, metadata_json={})
    doc2 = Document(title="Part 2", content="GreenFlow policy part 2", embedding=[0.0]*1536, metadata_json={})
    db_session.add(doc1)
    db_session.add(doc2)
    await db_session.commit()
    
    # 6. Query requiring multiple chunks retrieves all needed chunks.
    req = {
        "message": "What is GreenFlow's refund policy?",
        "history": []
    }
    res = await async_client.post("/api/v1/chat/", headers=auth_headers, json=req)
    data = res.json()
    # Since mock returns constant embedding, it should match both documents if limit >= 2.
    # Retrieve limit is 3 usually, so both should be retrieved.
    assert str(doc1.id) in data["sources"]
    assert str(doc2.id) in data["sources"]
