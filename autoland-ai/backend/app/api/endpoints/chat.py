from typing import Any
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
import logging

from app.api import deps
from app.db.models import User
from app.schemas.chat import ChatRequest, ChatResponse, SourceDocument
from app.agents.rag import get_embedding, retrieve_documents
from app.agents.rag_query import rag_query

logger = logging.getLogger(__name__)

router = APIRouter()

@router.post("/", response_model=ChatResponse)
async def chat_endpoint(
    *,
    db: AsyncSession = Depends(deps.get_db),
    chat_in: ChatRequest,
    current_user: User = Depends(deps.get_current_active_user),
) -> Any:
    """
    RAG Chat endpoint. Generates a response based on the query and retrieved context using LangGraph.
    """
    rag_initial_state = {
        "query": chat_in.message,
    }
    
    # Passing db session in configurable config
    rag_config = {"configurable": {"db": db}}
    
    try:
        rag_result_state = await rag_query.ainvoke(rag_initial_state, config=rag_config)
    except Exception as e:
        logger.error(f"Failed to generate response: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to generate response",
        )
        
    answer = rag_result_state.get("answer", "")
    sources_str_list = rag_result_state.get("sources", [])
    confidence = rag_result_state.get("confidence", 1.0)
    iterations = rag_result_state.get("iterations", 1)

    return ChatResponse(
        message=answer, 
        sources=sources_str_list,
        confidence=confidence,
        iterations=iterations
    )
