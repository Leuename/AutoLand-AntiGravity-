import uuid
from datetime import datetime
from decimal import Decimal
from typing import Optional
from pydantic import BaseModel, ConfigDict

class QuoteBase(BaseModel):
    status: str = "draft"  # draft, sent, accepted, rejected
    amount: Decimal
    description: Optional[str] = None
    valid_until: Optional[datetime] = None

class QuoteCreate(QuoteBase):
    customer_id: uuid.UUID
    property_id: uuid.UUID

class QuoteUpdate(BaseModel):
    status: Optional[str] = None
    amount: Optional[Decimal] = None
    description: Optional[str] = None
    valid_until: Optional[datetime] = None

class QuoteStatusUpdate(BaseModel):
    status: str  # accepted or rejected

class QuoteResponse(QuoteBase):
    id: uuid.UUID
    customer_id: uuid.UUID
    property_id: uuid.UUID
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
