import uuid
from datetime import datetime
from decimal import Decimal
from typing import Optional
from pydantic import BaseModel, ConfigDict

class InvoiceBase(BaseModel):
    status: str = "unpaid"  # unpaid, paid, overdue, void
    amount: Decimal
    due_date: datetime
    paid_at: Optional[datetime] = None

class InvoiceCreate(InvoiceBase):
    customer_id: uuid.UUID
    job_id: Optional[uuid.UUID] = None

class InvoiceUpdate(BaseModel):
    status: Optional[str] = None
    amount: Optional[Decimal] = None
    due_date: Optional[datetime] = None
    paid_at: Optional[datetime] = None

class InvoiceResponse(InvoiceBase):
    id: uuid.UUID
    customer_id: uuid.UUID
    job_id: Optional[uuid.UUID] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
