import pytest
from httpx import AsyncClient

@pytest.mark.asyncio
async def test_ambiguous_query_triggers_multiple_iterations(async_client: AsyncClient, auth_headers, mock_openai_e2e):
    req = {
        "message": "This is an Ambiguous query",
        "history": []
    }
    
    res = await async_client.post("/api/v1/chat/", headers=auth_headers, json=req)
    assert res.status_code == 200
    data = res.json()
    
    # 5. Ambiguous query triggers adaptive clarification or broader retrieval.
    # The mock is set up to return sufficient=False for "Ambiguous", forcing it to iterate.
    # Max iterations is 2, so it should exit with iterations=2.
    assert data["iterations"] == 2
    
@pytest.mark.asyncio
async def test_no_retrieval_routing(async_client: AsyncClient, auth_headers, mock_openai_e2e):
    req = {
        "message": "Who is the CEO of Tesla?",
        "history": []
    }
    
    res = await async_client.post("/api/v1/chat/", headers=auth_headers, json=req)
    assert res.status_code == 200
    data = res.json()
    
    # "Who is the CEO of Tesla?" triggers route="no_retrieval"
    assert data["iterations"] == 0
    assert data["message"] == "I am an assistant for AutoLand. I cannot answer queries about external companies."
