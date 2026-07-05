import uuid
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from sqlalchemy import func

from app.db.session import get_db
from app.db.models import Job, User
from app.schemas.job import JobCreate, JobUpdate, JobResponse
from app.schemas.pagination import PaginatedResponse
from app.api.deps import (
    get_current_active_user,
    get_current_active_operations,
    verify_owner_or_staff,
)

router = APIRouter()

@router.get("/", response_model=PaginatedResponse[JobResponse])
async def list_jobs(
    page: int = Query(1, ge=1),
    size: int = Query(10, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    offset = (page - 1) * size

    query = select(Job)
    if current_user.role not in ["admin", "operations"]:
        if not current_user.customer:
            return PaginatedResponse(items=[], total=0, page=page, size=size)
        query = query.filter(Job.customer_id == current_user.customer.id)

    count_query = select(func.count()).select_from(query.subquery())
    total_result = await db.execute(count_query)
    total = total_result.scalar() or 0

    result = await db.execute(query.offset(offset).limit(size))
    items = result.scalars().all()

    return PaginatedResponse(items=list(items), total=total, page=page, size=size)

@router.post("/", response_model=JobResponse, status_code=status.HTTP_201_CREATED)
async def create_job(
    job_in: JobCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_operations)
):
    job = Job(
        customer_id=job_in.customer_id,
        property_id=job_in.property_id,
        quote_id=job_in.quote_id,
        status=job_in.status,
        scheduled_start=job_in.scheduled_start,
        scheduled_end=job_in.scheduled_end,
        actual_start=job_in.actual_start,
        actual_end=job_in.actual_end,
        description=job_in.description,
    )
    db.add(job)
    await db.commit()
    await db.refresh(job)

    # If created directly as completed, trigger invoice generation task
    if job.status == "completed":
        from app.tasks.async_tasks import generate_invoice
        generate_invoice.delay(str(job.id))

    return job

@router.get("/{id}", response_model=JobResponse)
async def get_job(
    id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    result = await db.execute(select(Job).filter(Job.id == id))
    job = result.scalars().first()
    if not job:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Job not found"
        )
    verify_owner_or_staff(current_user, job.customer_id)
    return job

@router.put("/{id}", response_model=JobResponse)
async def update_job(
    id: uuid.UUID,
    job_in: JobUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_operations)
):
    result = await db.execute(select(Job).filter(Job.id == id))
    job = result.scalars().first()
    if not job:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Job not found"
        )

    old_status = job.status
    update_data = job_in.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(job, field, value)

    await db.commit()
    await db.refresh(job)

    # Trigger invoicing task on completed transition
    if job.status == "completed" and old_status != "completed":
        from app.tasks.async_tasks import generate_invoice
        generate_invoice.delay(str(job.id))

    return job

@router.delete("/{id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_job(
    id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_operations)
):
    result = await db.execute(select(Job).filter(Job.id == id))
    job = result.scalars().first()
    if not job:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Job not found"
        )
    await db.delete(job)
    await db.commit()
