## 2026-07-03T20:47:21Z

You are the Worker for Milestone 3: Auth, RBAC & Rate Limiting.
Your working directory is c:\Mine\code\Interview\AutoLand\.agents\worker_m3.
Your task is to implement JWT authentication, RBAC, and rate limiting in AutoLand AI's backend based on the analysis blueprint in c:\Mine\code\Interview\AutoLand\.agents\explorer_m3\analysis.md.

Specifically:
1. Update `backend/app/core/config.py` to add `SECRET_KEY`, `ALGORITHM` (default "HS256"), and `ACCESS_TOKEN_EXPIRE_MINUTES` (default 30).
2. Update `backend/app/core/security.py` to implement:
   - Password hashing with bcrypt: `get_password_hash(password: str) -> str` and `verify_password(plain_password: str, hashed_password: str) -> bool`.
   - JWT creation: `create_access_token(subject: Union[str, Any], expires_delta: Union[timedelta, None] = None) -> str`.
   - JWT decoding and verification: `decode_access_token(token: str) -> Optional[str]` which returns the subject (user ID) if valid.
3. Create `backend/app/api/deps.py` with:
   - FastAPI dependencies: `get_db() -> AsyncSession` (move/import from `session.py`), `get_current_user(token: str = Depends(oauth2_scheme), db: AsyncSession = Depends(get_db)) -> User`.
   - RBAC check dependencies: `RoleChecker` class or functions like `get_current_active_user`, `RoleRequired(["admin"])`, etc. support admin, operations, and customer roles.
   - Redis-backed rate limiter dependency/middleware. Use `redis.asyncio` with atomic hit counts and customizable window (e.g. limit requests per minute per IP address). Ensure it is fail-open if Redis is unreachable or times out.
4. Create `backend/app/api/endpoints/auth.py` with endpoints:
   - POST `/api/v1/auth/login`: Accepts OAuth2 password flow credentials (username/email & password), queries database to verify user, and returns access token.
   - GET `/api/v1/auth/me`: Returns the current user profile, secured by authentication.
   - A mock secure endpoint (e.g. GET `/api/v1/auth/admin-only` and GET `/api/v1/auth/operations-only`) to test RBAC roles.
5. Register the new auth endpoints in `backend/app/api/router.py`.
6. Implement comprehensive unit tests in `backend/app/tests/test_auth.py` using `pytest` and mock Redis/DB sessions (or using real containers since they are running). Test:
   - Login with valid and invalid credentials.
   - Accessing `/auth/me` with valid and invalid tokens.
   - RBAC rules: admin-only endpoints should reject customers with 403 Forbidden.
   - Rate limiting: exceeding limits should return 429 Too Many Requests.
7. Run the tests inside the Docker container to verify: `docker compose exec backend pytest`.
8. Write a handoff report at `c:\Mine\code\Interview\AutoLand\.agents\worker_m3\handoff.md` detailing implementation details, test outputs, and `/docs` verification.
