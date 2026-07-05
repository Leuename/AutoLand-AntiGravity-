import uuid
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from sqlalchemy import func

from app.db.session import get_db
from app.db.models import Invoice, User
from app.schemas.invoice import InvoiceCreate, InvoiceUpdate, InvoiceResponse
from app.schemas.pagination import PaginatedResponse
from app.api.deps import (
    get_current_active_user,
    get_current_active_operations,
    verify_owner_or_staff,
)

router = APIRouter()

@router.get("/", response_model=PaginatedResponse[InvoiceResponse])
async def list_invoices(
    page: int = Query(1, ge=1),
    size: int = Query(10, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    offset = (page - 1) * size

    query = select(Invoice)
    if current_user.role not in ["admin", "operations"]:
        if not current_user.customer:
            return PaginatedResponse(items=[], total=0, page=page, size=size)
        query = query.filter(Invoice.customer_id == current_user.customer.id)

    count_query = select(func.count()).select_from(query.subquery())
    total_result = await db.execute(count_query)
    total = total_result.scalar() or 0

    result = await db.execute(query.offset(offset).limit(size))
    items = result.scalars().all()

    return PaginatedResponse(items=list(items), total=total, page=page, size=size)

@router.post("/", response_model=InvoiceResponse, status_code=status.HTTP_201_CREATED)
async def create_invoice(
    invoice_in: InvoiceCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_operations)
):
    invoice = Invoice(
        customer_id=invoice_in.customer_id,
        job_id=invoice_in.job_id,
        status=invoice_in.status,
        amount=invoice_in.amount,
        due_date=invoice_in.due_date,
        paid_at=invoice_in.paid_at,
    )
    db.add(invoice)
    await db.commit()
    await db.refresh(invoice)
    return invoice

@router.get("/{id}", response_model=InvoiceResponse)
async def get_invoice(
    id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    result = await db.execute(select(Invoice).filter(Invoice.id == id))
    invoice = result.scalars().first()
    if not invoice:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invoice not found"
        )
    verify_owner_or_staff(current_user, invoice.customer_id)
    return invoice

@router.put("/{id}", response_model=InvoiceResponse)
async def update_invoice(
    id: uuid.UUID,
    invoice_in: InvoiceUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_operations)
):
    result = await db.execute(select(Invoice).filter(Invoice.id == id))
    invoice = result.scalars().first()
    if not invoice:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invoice not found"
        )

    update_data = invoice_in.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(invoice, field, value)

    await db.commit()
    await db.refresh(invoice)
    return invoice

@router.delete("/{id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_invoice(
    id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_operations)
):
    result = await db.execute(select(Invoice).filter(Invoice.id == id))
    invoice = result.scalars().first()
    if not invoice:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invoice not found"
        )
    await db.delete(invoice)
    await db.commit()
