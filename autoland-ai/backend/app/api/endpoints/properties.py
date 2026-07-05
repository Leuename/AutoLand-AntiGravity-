import uuid
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from sqlalchemy import func

from app.db.session import get_db
from app.db.models import Property, User
from app.schemas.property import PropertyCreate, PropertyUpdate, PropertyResponse
from app.schemas.pagination import PaginatedResponse
from app.api.deps import (
    get_current_active_user,
    get_current_active_operations,
    verify_owner_or_staff,
)

router = APIRouter()

@router.get("/", response_model=PaginatedResponse[PropertyResponse])
async def list_properties(
    page: int = Query(1, ge=1),
    size: int = Query(10, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    offset = (page - 1) * size

    # Filter base query on role
    query = select(Property)
    if current_user.role not in ["admin", "operations"]:
        if not current_user.customer:
            return PaginatedResponse(items=[], total=0, page=page, size=size)
        query = query.filter(Property.customer_id == current_user.customer.id)

    # Get count
    count_query = select(func.count()).select_from(query.subquery())
    total_result = await db.execute(count_query)
    total = total_result.scalar() or 0

    # Get items
    result = await db.execute(query.offset(offset).limit(size))
    items = result.scalars().all()

    return PaginatedResponse(items=list(items), total=total, page=page, size=size)

@router.post("/", response_model=PropertyResponse, status_code=status.HTTP_201_CREATED)
async def create_property(
    property_in: PropertyCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    # Enforce tenant isolation for customer creating property
    if current_user.role not in ["admin", "operations"]:
        if not current_user.customer or property_in.customer_id != current_user.customer.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: You cannot create properties for another customer."
            )

    # Verify that the customer exists
    # ... (optionally check customer in db, but not strictly required unless FK constraints fail)

    property_obj = Property(
        customer_id=property_in.customer_id,
        address=property_in.address,
        city=property_in.city,
        state=property_in.state,
        zip_code=property_in.zip_code,
        size_sqft=property_in.size_sqft,
        property_type=property_in.property_type
    )
    db.add(property_obj)
    await db.commit()
    await db.refresh(property_obj)
    return property_obj

@router.get("/{id}", response_model=PropertyResponse)
async def get_property(
    id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    result = await db.execute(select(Property).filter(Property.id == id))
    property_obj = result.scalars().first()
    if not property_obj:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Property not found"
        )
    
    verify_owner_or_staff(current_user, property_obj.customer_id)
    return property_obj

@router.put("/{id}", response_model=PropertyResponse)
async def update_property(
    id: uuid.UUID,
    property_in: PropertyUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    result = await db.execute(select(Property).filter(Property.id == id))
    property_obj = result.scalars().first()
    if not property_obj:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Property not found"
        )

    verify_owner_or_staff(current_user, property_obj.customer_id)

    update_data = property_in.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(property_obj, field, value)

    await db.commit()
    await db.refresh(property_obj)
    return property_obj

@router.delete("/{id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_property(
    id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_operations)
):
    result = await db.execute(select(Property).filter(Property.id == id))
    property_obj = result.scalars().first()
    if not property_obj:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Property not found"
        )
    await db.delete(property_obj)
    await db.commit()
