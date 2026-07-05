from typing import Any
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api import deps
from app.db.models import Document, User
from app.schemas.document import DocumentCreate, DocumentResponse
from app.agents.rag import get_embedding

router = APIRouter()

@router.post("/", response_model=DocumentResponse, status_code=status.HTTP_201_CREATED)
async def create_document(
    *,
    db: AsyncSession = Depends(deps.get_db),
    document_in: DocumentCreate,
    current_user: User = Depends(deps.get_current_active_admin),
) -> Any:
    """
    Create a new document in the knowledge base and generate its vector embedding.
    Requires admin privileges.
    """
    try:
        embedding = await get_embedding(document_in.content)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to generate embedding: {str(e)}",
        )

    db_obj = Document(
        title=document_in.title,
        content=document_in.content,
        metadata_json=document_in.metadata_json,
        embedding=embedding,
    )
    db.add(db_obj)
    await db.commit()
    await db.refresh(db_obj)
    return db_obj
