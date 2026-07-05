import uuid
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from sqlalchemy import func

from app.db.session import get_db
from app.db.models import Quote, User
from app.schemas.quote import QuoteCreate, QuoteUpdate, QuoteStatusUpdate, QuoteResponse
from app.schemas.pagination import PaginatedResponse
from app.api.deps import (
    get_current_active_user,
    get_current_active_operations,
    verify_owner_or_staff,
)

router = APIRouter()

@router.get("/", response_model=PaginatedResponse[QuoteResponse])
async def list_quotes(
    page: int = Query(1, ge=1),
    size: int = Query(10, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    offset = (page - 1) * size

    query = select(Quote)
    if current_user.role not in ["admin", "operations"]:
        if not current_user.customer:
            return PaginatedResponse(items=[], total=0, page=page, size=size)
        query = query.filter(Quote.customer_id == current_user.customer.id)

    count_query = select(func.count()).select_from(query.subquery())
    total_result = await db.execute(count_query)
    total = total_result.scalar() or 0

    result = await db.execute(query.offset(offset).limit(size))
    items = result.scalars().all()

    return PaginatedResponse(items=list(items), total=total, page=page, size=size)

@router.post("/", response_model=QuoteResponse, status_code=status.HTTP_201_CREATED)
async def create_quote(
    quote_in: QuoteCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_operations)
):
    quote = Quote(
        customer_id=quote_in.customer_id,
        property_id=quote_in.property_id,
        status=quote_in.status,
        amount=quote_in.amount,
        description=quote_in.description,
        valid_until=quote_in.valid_until,
    )
    db.add(quote)
    await db.commit()
    await db.refresh(quote)
    return quote

@router.get("/{id}", response_model=QuoteResponse)
async def get_quote(
    id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    result = await db.execute(select(Quote).filter(Quote.id == id))
    quote = result.scalars().first()
    if not quote:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Quote not found"
        )
    verify_owner_or_staff(current_user, quote.customer_id)
    return quote

@router.put("/{id}", response_model=QuoteResponse)
async def update_quote(
    id: uuid.UUID,
    quote_in: QuoteUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_operations)
):
    result = await db.execute(select(Quote).filter(Quote.id == id))
    quote = result.scalars().first()
    if not quote:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Quote not found"
        )

    update_data = quote_in.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(quote, field, value)

    await db.commit()
    await db.refresh(quote)
    return quote

@router.patch("/{id}/accept", response_model=QuoteResponse)
async def accept_reject_quote(
    id: uuid.UUID,
    status_update: QuoteStatusUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    if status_update.status not in ["accepted", "rejected"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Status must be 'accepted' or 'rejected'"
        )

    result = await db.execute(select(Quote).filter(Quote.id == id))
    quote = result.scalars().first()
    if not quote:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Quote not found"
        )

    verify_owner_or_staff(current_user, quote.customer_id)

    quote.status = status_update.status
    await db.commit()
    await db.refresh(quote)
    return quote

@router.delete("/{id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_quote(
    id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_operations)
):
    result = await db.execute(select(Quote).filter(Quote.id == id))
    quote = result.scalars().first()
    if not quote:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Quote not found"
        )
    await db.delete(quote)
    await db.commit()
