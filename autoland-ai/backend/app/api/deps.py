import uuid
from typing import AsyncGenerator, Optional, List
from fastapi import Depends, HTTPException, status, Request
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from app.core.config import settings
from app.core.security import decode_access_token
from app.db.session import get_db
from app.db.models import User
import redis.asyncio as aioredis
import logging

logger = logging.getLogger(__name__)

oauth2_scheme = OAuth2PasswordBearer(
    tokenUrl="/api/v1/auth/login"
)

async def get_current_user(
    db: AsyncSession = Depends(get_db),
    token: str = Depends(oauth2_scheme)
) -> User:
    """
    Extracts the user from the JWT.
    Raises 401 HTTP exception if verification fails or the user does not exist.
    """
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    user_id_str = decode_access_token(token)
    if user_id_str is None:
        raise credentials_exception
        
    try:
        user_id = uuid.UUID(user_id_str)
    except ValueError:
        raise credentials_exception
        
    from sqlalchemy.orm import selectinload
    result = await db.execute(
        select(User).options(selectinload(User.customer)).filter(User.id == user_id)
    )
    user = result.scalars().first()
    if user is None:
        raise credentials_exception
    return user


def verify_owner_or_staff(current_user: User, resource_customer_id: uuid.UUID):
    """
    Enforces tenant isolation. 
    Allows access if the user is admin/operations, or if the user's customer record matches the resource.
    """
    if current_user.role in ["admin", "operations"]:
        return
    if not current_user.customer or current_user.customer.id != resource_customer_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: You do not own this resource."
        )



def get_current_active_user(
    current_user: User = Depends(get_current_user)
) -> User:
    """Verifies that the retrieved user is active."""
    if not current_user.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Inactive user"
        )
    return current_user


# Class-based role checker for flexible routes
class RoleChecker:
    def __init__(self, allowed_roles: List[str]):
        self.allowed_roles = allowed_roles

    def __call__(self, current_user: User = Depends(get_current_active_user)) -> User:
        if current_user.role not in self.allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="The user doesn't have enough privileges"
            )
        return current_user


# Helper dependencies for common roles
def get_current_active_admin(
    current_user: User = Depends(get_current_active_user)
) -> User:
    """Allows only admin role."""
    if current_user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="The user doesn't have enough privileges"
        )
    return current_user


def get_current_active_operations(
    current_user: User = Depends(get_current_active_user)
) -> User:
    """Allows operations and admin roles."""
    if current_user.role not in ["operations", "admin"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="The user doesn't have enough privileges"
        )
    return current_user


# Global Redis client instance
redis_client: Optional[aioredis.Redis] = None

def get_redis_client() -> aioredis.Redis:
    """Retrieves or instantiates the global async Redis client."""
    global redis_client
    if redis_client is None:
        redis_client = aioredis.from_url(settings.REDIS_URL, decode_responses=True)
    return redis_client


class RateLimiter:
    """
    Fixed-window rate limiting dependency for FastAPI routes.
    """
    def __init__(self, requests_limit: int = 60, window_seconds: int = 60):
        self.requests_limit = requests_limit
        self.window_seconds = window_seconds

    async def __call__(
        self, 
        request: Request, 
        redis: aioredis.Redis = Depends(get_redis_client)
    ):
        # Retrieve IP and path
        client_ip = request.client.host if request.client else "127.0.0.1"
        endpoint = request.url.path
        
        # Redis key format: rate_limit:{IP}:{endpoint}
        key = f"rate_limit:{client_ip}:{endpoint}"
        
        try:
            # Transactional atomic command pipeline
            async with redis.pipeline(transaction=True) as pipe:
                await pipe.incr(key)
                await pipe.ttl(key)
                res = await pipe.execute()
                
            current_count = res[0]
            ttl = res[1]
            
            # If the key is new, set expire time
            if current_count == 1 or ttl == -1:
                await redis.expire(key, self.window_seconds)
                ttl = self.window_seconds
                
            if current_count > self.requests_limit:
                # Return standard 429 Too Many Requests
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail={
                        "error": "Too Many Requests",
                        "message": f"Rate limit exceeded. Limit is {self.requests_limit} requests per {self.window_seconds} seconds.",
                        "retry_after_seconds": ttl if ttl > 0 else self.window_seconds
                    },
                    headers={"Retry-After": str(ttl)}
                )
        except HTTPException:
            raise
        except Exception as e:
            # Fallback fail-open strategy: log Redis issue but do not block user request
            logger.warning(f"Redis rate limiter failed: {e}. Falling open.")
            pass
