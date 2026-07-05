import uuid
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from sqlalchemy import func

from app.db.session import get_db
from app.db.models import EmailMessage, User
from app.schemas.email import EmailMessageCreate, EmailMessageUpdate, EmailMessageResponse
from app.schemas.pagination import PaginatedResponse
from app.api.deps import (
    get_current_active_user,
    get_current_active_operations,
    verify_owner_or_staff,
)

router = APIRouter()

@router.get("/", response_model=PaginatedResponse[EmailMessageResponse])
async def list_emails(
    page: int = Query(1, ge=1),
    size: int = Query(10, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    offset = (page - 1) * size

    query = select(EmailMessage)
    if current_user.role not in ["admin", "operations"]:
        if not current_user.customer:
            return PaginatedResponse(items=[], total=0, page=page, size=size)
        query = query.filter(EmailMessage.customer_id == current_user.customer.id)

    count_query = select(func.count()).select_from(query.subquery())
    total_result = await db.execute(count_query)
    total = total_result.scalar() or 0

    result = await db.execute(query.offset(offset).limit(size))
    items = result.scalars().all()

    return PaginatedResponse(items=list(items), total=total, page=page, size=size)

@router.post("/", response_model=EmailMessageResponse, status_code=status.HTTP_201_CREATED)
async def create_email(
    email_in: EmailMessageCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_operations)
):
    email = EmailMessage(
        customer_id=email_in.customer_id,
        direction=email_in.direction,
        sender=email_in.sender,
        recipient=email_in.recipient,
        subject=email_in.subject,
        body=email_in.body,
        intent=email_in.intent,
        sentiment=email_in.sentiment,
        status=email_in.status,
    )
    db.add(email)
    await db.commit()
    await db.refresh(email)

    # Trigger async processing task if the email is inbound and pending
    if email.direction == "inbound" and email.status == "pending":
        from app.tasks.async_tasks import process_incoming_email
        process_incoming_email.delay(str(email.id))

    return email

@router.get("/{id}", response_model=EmailMessageResponse)
async def get_email(
    id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    result = await db.execute(select(EmailMessage).filter(EmailMessage.id == id))
    email = result.scalars().first()
    if not email:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Email not found"
        )
    # Check ownership (if email has a customer_id, verify customer owns it)
    if email.customer_id:
        verify_owner_or_staff(current_user, email.customer_id)
    elif current_user.role not in ["admin", "operations"]:
        # Customer cannot access emails not associated with any customer
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: You do not own this resource."
        )
    return email

@router.put("/{id}", response_model=EmailMessageResponse)
async def update_email(
    id: uuid.UUID,
    email_in: EmailMessageUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_operations)
):
    result = await db.execute(select(EmailMessage).filter(EmailMessage.id == id))
    email = result.scalars().first()
    if not email:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Email not found"
        )

    update_data = email_in.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(email, field, value)

    await db.commit()
    await db.refresh(email)
    return email

@router.delete("/{id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_email(
    id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_operations)
):
    result = await db.execute(select(EmailMessage).filter(EmailMessage.id == id))
    email = result.scalars().first()
    if not email:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Email not found"
        )
    await db.delete(email)
    await db.commit()
