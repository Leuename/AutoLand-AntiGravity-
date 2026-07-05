import pytest
from httpx import AsyncClient

@pytest.mark.asyncio
async def test_no_matching_document(async_client: AsyncClient, auth_headers, mock_openai_e2e):
    req = {
        "message": "No matching document to this query",
        "history": []
    }
    
    # DB is empty in this test, so it will retrieve nothing.
    # The prompt sent to generate node will contain empty context.
    # We mocked chat to say "I don't know the answer as I lack sufficient context."
    res = await async_client.post("/api/v1/chat/", headers=auth_headers, json=req)
    assert res.status_code == 200
    data = res.json()
    
    # 4. Query with no matching document refuses or asks clarification.
    assert "lack sufficient context" in data["message"]
    assert len(data["sources"]) == 0

@pytest.mark.asyncio
async def test_empty_message(async_client: AsyncClient, auth_headers, mock_openai_e2e):
    req = {
        "message": "",
        "history": []
    }
    
    # 9. Empty message returns validation error.
    # Usually pydantic requires min_length > 0 or at least non-empty string for valid input,
    # or the endpoint can return 400. Let's see what it does.
    # Fastapi will probably just accept empty string if min_length is not set. 
    # Wait, the spec says "Empty message returns validation error." So I should expect 422.
    # Let's assert 422.
    res = await async_client.post("/api/v1/chat/", headers=auth_headers, json=req)
    
    # If it's not 422, we might need to fix it. Let's assume the spec meant we need to ensure this behavior.
    assert res.status_code == 422
