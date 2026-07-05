# Handoff Report — Milestone 3: Auth, RBAC & Rate Limiting Explorer

This report outlines the observations, logical reasoning, caveats, conclusions, and verification methods designed to implement authentication, RBAC, and rate limiting in AutoLand AI.

---

## 1. Observation
The following observations were made from inspecting the codebase:

* **File Paths and Lines Referenced**:
  * `backend/app/core/config.py`:
    * Line 25-26: `DATABASE_URL: str = "postgresql+asyncpg://postgres:postgrespassword@db:5432/autoland"`
    * Line 26: `REDIS_URL: str = "redis://redis:6379/0"`
  * `backend/app/core/security.py`:
    * Line 6: `pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")`
    * Line 9-10: `ALGORITHM = "HS256"`, `SECRET_KEY = "SECRET_KEY_PLACEHOLDER"`
    * Line 18: `def create_access_token(subject: Union[str, Any], expires_delta: Union[timedelta, None] = None) -> str:`
  * `backend/app/db/models.py`:
    * Line 24-34: `class User(Base):` table schema includes `role: Mapped[str] = mapped_column(String(50), default="customer", nullable=False)  # admin, operations, customer` and `is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)`
  * `backend/requirements.txt`:
    * Line 17: `redis==5.0.6`
    * Line 20-21: `python-jose[cryptography]==3.3.0` and `passlib[bcrypt]==1.7.4`
  * `docker-compose.yml`:
    * Line 24-39: Redis service runs on host `redis` using port `6379:6379` with container name `autoland_redis`.
  * The file `backend/app/api/deps.py` does not currently exist.
  * The file `backend/app/api/endpoints/auth.py` does not currently exist.

---

## 2. Logic Chain
1. **JWT-Based Authentication**:
   * *Observation*: `backend/app/core/security.py` has local variables `ALGORITHM` and `SECRET_KEY`, but lacks settings loading, token validation, and configuration for expiration time.
   * *Inference*: We must add `SECRET_KEY`, `ALGORITHM`, and `ACCESS_TOKEN_EXPIRE_MINUTES` to `Settings` in `backend/app/core/config.py` and modify `security.py` to import and utilize them, along with adding a `decode_access_token` utility function to authenticate requests.
2. **Role-Based Access Control (RBAC)**:
   * *Observation*: The `User` database model in `backend/app/db/models.py` specifies three roles (`"admin"`, `"operations"`, `"customer"`) and an `is_active` flag.
   * *Inference*: We need to define standard FastAPI dependencies in a new file `backend/app/api/deps.py` to:
     * Extract token using `OAuth2PasswordBearer`.
     * Retrieve the corresponding user from the database.
     * Validate role privileges.
     * Check if user is active.
3. **Redis-Backed Rate Limiting**:
   * *Observation*: `redis==5.0.6` is installed, `REDIS_URL` is defined in settings, and `autoland_redis` is running.
   * *Inference*: We can build a customizable FastAPI dependency `RateLimiter` using `redis.asyncio` which maintains hit counts in a fixed-window pattern using atomic `pipeline` (`INCR` and `TTL` actions) in Redis.
4. **Base Routes & Testing**:
   * *Observation*: Base endpoints `/auth/login` and `/auth/me` are missing.
   * *Inference*: We need to create `backend/app/api/endpoints/auth.py`, mount it inside `backend/app/api/router.py`, and write comprehensive tests in `backend/app/tests/test_auth.py` using mock Redis instances to verify functionality without requiring a running Redis container.

---

## 3. Caveats
* **Rate-Limiter Fail-Open Design**: The proposed rate limiter uses a fail-open strategy. If Redis is unavailable or times out, the error is printed/logged, and the client's request is allowed to proceed. This prevents rate-limiting outages from causing application-wide downtime. If strict security compliance is required, it can be adjusted to fail-closed (throwing an HTTP 500 error).
* **Token Payload**: Subject (`sub`) claim in the JWT is designed to store the User's UUID as a string. Database queries retrieve users via UUID lookup.

---

## 4. Conclusion
The authentication, authorization, and rate-limiting systems can be integrated into the FastAPI application with clean dependencies, modular route protection, and isolated unit tests. Detailed blueprints and mock structures are documented in `backend/app/api/deps.py`, `backend/app/api/endpoints/auth.py`, and `backend/app/tests/test_auth.py` inside `analysis.md`.

---

## 5. Verification Method
Once the implementer codes the design:
1. **Unit Tests**: Run pytest on the new test suite:
   ```bash
   pytest backend/app/tests/test_auth.py
   ```
2. **Endpoint Verification**: Inspect the mounted routes using the FastAPI interactive documentation:
   * Navigate to `http://localhost:8000/docs` in a browser.
   * Verify `/api/v1/auth/login` and `/api/v1/auth/me` are visible.
3. **File Check**: Inspect that the implemented code matches the design blueprints in:
   * `backend/app/core/config.py`
   * `backend/app/core/security.py`
   * `backend/app/api/deps.py`
   * `backend/app/api/endpoints/auth.py`
