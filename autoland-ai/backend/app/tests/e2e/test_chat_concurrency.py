import pytest
import asyncio
from httpx import AsyncClient

@pytest.mark.asyncio
async def test_concurrent_requests(async_client: AsyncClient, auth_headers, mock_openai_e2e):
    req1 = {
        "message": "What is GreenFlow's refund policy?",
        "history": []
    }
    
    req2 = {
        "message": "Who is the CEO of Tesla?",
        "history": []
    }
    
    req3 = {
        "message": "No matching document",
        "history": []
    }
    
    # Run requests concurrently
    tasks = [
        async_client.post("/api/v1/chat/", headers=auth_headers, json=req1),
        async_client.post("/api/v1/chat/", headers=auth_headers, json=req2),
        async_client.post("/api/v1/chat/", headers=auth_headers, json=req3)
    ]
    
    results = await asyncio.gather(*tasks)
    
    res1, res2, res3 = results
    
    assert res1.status_code == 200
    assert res2.status_code == 200
    assert res3.status_code == 200
    
    data1 = res1.json()
    data2 = res2.json()
    data3 = res3.json()
    
    # Verify no state leakage - each gets its unique mocked response based on its unique query.
    assert "100% refund" in data1["message"]
    assert "cannot answer queries about external companies" in data2["message"]
    assert "lack sufficient context" in data3["message"]
    
    # Concurrency limit verification isn't strictly needed if we just assert it works without state leakage.
