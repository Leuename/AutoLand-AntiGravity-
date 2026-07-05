import uuid
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict

class PropertyBase(BaseModel):
    address: str
    city: Optional[str] = None
    state: Optional[str] = None
    zip_code: Optional[str] = None
    size_sqft: float
    property_type: str  # residential, commercial

class PropertyCreate(PropertyBase):
    customer_id: uuid.UUID

class PropertyUpdate(BaseModel):
    address: Optional[str] = None
    city: Optional[str] = None
    state: Optional[str] = None
    zip_code: Optional[str] = None
    size_sqft: Optional[float] = None
    property_type: Optional[str] = None

class PropertyResponse(PropertyBase):
    id: uuid.UUID
    customer_id: uuid.UUID
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
