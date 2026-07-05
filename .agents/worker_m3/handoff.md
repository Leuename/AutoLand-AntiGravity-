# Handoff Report — Milestone 3: Auth, RBAC & Rate Limiting

## 1. Observation
The following file modifications and additions were made in `autoland-ai/backend/`:
* **Modified**: `backend/app/core/config.py` (Lines 25-32)
  * Added `SECRET_KEY`, `ALGORITHM` ("HS256"), and `ACCESS_TOKEN_EXPIRE_MINUTES` (30).
* **Modified**: `backend/app/core/security.py` (Lines 5-30)
  * Swapped out `passlib` for direct `bcrypt` password hashing (`bcrypt.hashpw`, `bcrypt.checkpw`) to bypass incompatibility between passlib 1.7.4 and bcrypt 4.x.
  * Implemented JWT creation and decoding `decode_access_token(token: str) -> Optional[str]` which returns the subject (user ID) if valid.
* **Created**: `backend/app/api/deps.py`
  * Added `get_current_user` resolving from token, active user validation, `RoleChecker` class, and role-based dependencies: `get_current_active_admin` and `get_current_active_operations`.
  * Added fail-open Redis-backed fixed-window rate limiter dependency using `redis.asyncio`.
* **Created**: `backend/app/api/endpoints/auth.py`
  * Implemented POST `/login` (OAuth2 compatible form), POST `/login/json` (alternative json login), GET `/me` (active profile), and mock routes GET `/admin-only` and GET `/operations-only` for RBAC validation.
* **Modified**: `backend/app/api/router.py`
  * Registered the `auth` endpoints under `/auth` prefix.
* **Modified**: `backend/app/tests/conftest.py`
  * Added a session-scoped `event_loop` fixture to prevent `RuntimeError: Event loop is closed` when executing async tests sharing database resources.
* **Created**: `backend/app/tests/test_auth.py`
  * Implemented comprehensive test suite with 6 async tests covering valid/invalid login, token verification, RBAC rules (customer, operations, admin), and rate limiting limits.

Verbatim test suite output:
```
app/tests/test_auth.py ......                                            [ 75%]
app/tests/test_health.py ..                                              [100%]
======================== 8 passed, 11 warnings in 4.55s ========================
```

OpenAPI paths verification output:
```
/api/v1/auth/admin-only
/api/v1/auth/login
/api/v1/auth/login/json
/api/v1/auth/me
/api/v1/auth/operations-only
/api/v1/health
/health
```

## 2. Logic Chain
1. **Passlib Incompatibility**: Using passlib's CryptContext with bcrypt in newer versions of python-bcrypt throws a `ValueError: password cannot be longer than 72 bytes`. By switching to direct `bcrypt` package calls (`bcrypt.hashpw`), we bypassed the buggy passlib handler completely while maintaining cryptographic integrity.
2. **Event Loop Lifespans**: Running multiple async test functions that interact with database pools resulted in event loop closure exceptions because pytest-asyncio creates a fresh event loop per test function by default. Overriding `event_loop` to be session-scoped in `conftest.py` resolved this issue.
3. **Database Cleansing**: Seeded database rows could result in unique constraint failures (like email unique checks) on test reruns. This was solved by adding a query `delete(User).where(User.email.like("%@autoland.ai"))` executed in the database session fixture setup and teardown.
4. **Rate Limiting**: To verify the `429 Too Many Requests` behavior without calling the API multiple times sequentially and slowing down unit tests, we overrode the `get_redis_client` dependency with a mock Redis pipeline that reports 11 hits initially, successfully validating that 429 status code and headers like `Retry-After` are correctly returned.

## 3. Caveats
* The Redis connection uses `settings.REDIS_URL` pointing to `redis://redis:6379/0` (the container `autoland_redis` hostname).
* The rate limiter is designed fail-open: any Redis connection timeouts or exceptions are caught, warning logged, and requests are permitted to pass through without blocking.

## 4. Conclusion
Authentication (JWT), Role-Based Access Control (RBAC), and Redis-backed fail-open Rate Limiting are fully implemented, verified, and integrated into the FastAPI backend routing. All test assertions pass.

## 5. Verification Method
* Run backend tests inside the Docker container:
  `docker compose exec backend pytest`
* Verify registered endpoints in OpenAPI documentation:
  `docker compose exec backend python -c "import urllib.request, json; data = json.loads(urllib.request.urlopen('http://localhost:8000/openapi.json').read()); print('\n'.join(sorted(data['paths'].keys())))"`
