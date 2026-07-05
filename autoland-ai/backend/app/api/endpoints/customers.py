import uuid
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from sqlalchemy import func

from app.db.session import get_db
from app.db.models import Customer, User
from app.schemas.customer import CustomerCreate, CustomerUpdate, CustomerResponse
from app.schemas.pagination import PaginatedResponse
from app.api.deps import (
    get_current_active_user,
    get_current_active_operations,
    verify_owner_or_staff,
)

router = APIRouter()

@router.get("/", response_model=PaginatedResponse[CustomerResponse])
async def list_customers(
    page: int = Query(1, ge=1),
    size: int = Query(10, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_operations)
):
    offset = (page - 1) * size
    total_result = await db.execute(select(func.count()).select_from(Customer))
    total = total_result.scalar() or 0

    result = await db.execute(select(Customer).offset(offset).limit(size))
    items = result.scalars().all()

    return PaginatedResponse(items=list(items), total=total, page=page, size=size)

@router.post("/", response_model=CustomerResponse, status_code=status.HTTP_201_CREATED)
async def create_customer(
    customer_in: CustomerCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_operations)
):
    # Check email uniqueness
    email_check = await db.execute(select(Customer).filter(Customer.email == customer_in.email))
    if email_check.scalars().first():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Customer email already registered"
        )

    customer = Customer(
        first_name=customer_in.first_name,
        last_name=customer_in.last_name,
        phone=customer_in.phone,
        email=customer_in.email,
        user_id=customer_in.user_id,
    )
    db.add(customer)
    await db.commit()
    await db.refresh(customer)
    return customer

@router.get("/{id}", response_model=CustomerResponse)
async def get_customer(
    id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    verify_owner_or_staff(current_user, id)
    result = await db.execute(select(Customer).filter(Customer.id == id))
    customer = result.scalars().first()
    if not customer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Customer not found"
        )
    return customer

@router.put("/{id}", response_model=CustomerResponse)
async def update_customer(
    id: uuid.UUID,
    customer_in: CustomerUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    verify_owner_or_staff(current_user, id)
    result = await db.execute(select(Customer).filter(Customer.id == id))
    customer = result.scalars().first()
    if not customer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Customer not found"
        )

    update_data = customer_in.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(customer, field, value)

    await db.commit()
    await db.refresh(customer)
    return customer

@router.delete("/{id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_customer(
    id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_operations)
):
    result = await db.execute(select(Customer).filter(Customer.id == id))
    customer = result.scalars().first()
    if not customer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Customer not found"
        )
    await db.delete(customer)
    await db.commit()
