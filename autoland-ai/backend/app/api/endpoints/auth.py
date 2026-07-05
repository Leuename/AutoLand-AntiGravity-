from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from pydantic import BaseModel, EmailStr
import uuid

from app.db.session import get_db
from app.db.models import User
from app.core.security import verify_password, create_access_token
from app.api.deps import (
    get_current_active_user,
    get_current_active_admin,
    get_current_active_operations,
    RateLimiter,
)

router = APIRouter()

# Schemas
class Token(BaseModel):
    access_token: str
    token_type: str

class UserResponse(BaseModel):
    id: uuid.UUID
    email: EmailStr
    role: str
    is_active: bool

    class Config:
        from_attributes = True

class LoginRequest(BaseModel):
    email: EmailStr
    password: str

@router.post("/login", response_model=Token, dependencies=[Depends(RateLimiter(requests_limit=10, window_seconds=60))])
async def login_access_token(
    db: AsyncSession = Depends(get_db),
    form_data: OAuth2PasswordRequestForm = Depends()
) -> Token:
    """
    OAuth2 compatible form token login. Throttled to 10 requests per minute.
    """
    result = await db.execute(select(User).filter(User.email == form_data.username))
    user = result.scalars().first()
    
    if not user or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Incorrect email or password",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Inactive user",
        )
    
    access_token = create_access_token(subject=str(user.id))
    return Token(access_token=access_token, token_type="bearer")


@router.post("/login/json", response_model=Token, dependencies=[Depends(RateLimiter(requests_limit=10, window_seconds=60))])
async def login_json(
    login_data: LoginRequest,
    db: AsyncSession = Depends(get_db)
) -> Token:
    """
    JSON-based login alternative. Throttled to 10 requests per minute.
    """
    result = await db.execute(select(User).filter(User.email == login_data.email))
    user = result.scalars().first()
    
    if not user or not verify_password(login_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Incorrect email or password",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Inactive user",
        )
    
    access_token = create_access_token(subject=str(user.id))
    return Token(access_token=access_token, token_type="bearer")


@router.get("/me", response_model=UserResponse)
async def read_user_me(
    current_user: User = Depends(get_current_active_user)
) -> UserResponse:
    """
    Returns profile information of the current logged-in user.
    """
    return current_user


@router.get("/admin-only")
async def read_admin_only(
    current_user: User = Depends(get_current_active_admin)
):
    """
    Mock admin-only route to test RBAC roles.
    """
    return {"message": "Welcome, admin!", "user": current_user.email}


@router.get("/operations-only")
async def read_operations_only(
    current_user: User = Depends(get_current_active_operations)
):
    """
    Mock operations-only route to test RBAC roles.
    """
    return {"message": "Welcome, operations/admin!", "user": current_user.email}
