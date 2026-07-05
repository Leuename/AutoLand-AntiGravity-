import uuid
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict

class EmailMessageBase(BaseModel):
    direction: str  # inbound, outbound
    sender: str
    recipient: str
    subject: Optional[str] = None
    body: str
    intent: Optional[str] = None
    sentiment: Optional[str] = None
    status: str = "pending"  # pending, processed, failed

class EmailMessageCreate(EmailMessageBase):
    customer_id: Optional[uuid.UUID] = None

class EmailMessageUpdate(BaseModel):
    direction: Optional[str] = None
    sender: Optional[str] = None
    recipient: Optional[str] = None
    subject: Optional[str] = None
    body: Optional[str] = None
    intent: Optional[str] = None
    sentiment: Optional[str] = None
    status: Optional[str] = None

class EmailMessageResponse(EmailMessageBase):
    id: uuid.UUID
    customer_id: Optional[uuid.UUID] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
