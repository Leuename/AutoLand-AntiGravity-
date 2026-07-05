from typing import Optional, Dict, Any
from pydantic import BaseModel, Field
import uuid
from datetime import datetime

class DocumentBase(BaseModel):
    title: str = Field(..., description="Title of the document")
    content: str = Field(..., description="Text content of the document")
    metadata_json: Optional[Dict[str, Any]] = Field(None, description="Optional metadata")

class DocumentCreate(DocumentBase):
    pass

class DocumentResponse(DocumentBase):
    id: uuid.UUID
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True
