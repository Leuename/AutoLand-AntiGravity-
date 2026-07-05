import uuid
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict

class JobBase(BaseModel):
    status: str = "scheduled"  # scheduled, in_progress, completed, cancelled
    scheduled_start: Optional[datetime] = None
    scheduled_end: Optional[datetime] = None
    actual_start: Optional[datetime] = None
    actual_end: Optional[datetime] = None
    description: Optional[str] = None

class JobCreate(JobBase):
    customer_id: uuid.UUID
    property_id: uuid.UUID
    quote_id: Optional[uuid.UUID] = None

class JobUpdate(BaseModel):
    status: Optional[str] = None
    scheduled_start: Optional[datetime] = None
    scheduled_end: Optional[datetime] = None
    actual_start: Optional[datetime] = None
    actual_end: Optional[datetime] = None
    description: Optional[str] = None

class JobResponse(JobBase):
    id: uuid.UUID
    customer_id: uuid.UUID
    property_id: uuid.UUID
    quote_id: Optional[uuid.UUID] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
