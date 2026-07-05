# Progress - Milestone 3: Auth, RBAC & Rate Limiting

Last visited: 2026-07-03T20:50:00Z

## Status
- **config.py updated**: Added `SECRET_KEY`, `ALGORITHM`, and `ACCESS_TOKEN_EXPIRE_MINUTES`. (Completed)
- **security.py updated**: Implemented password hashing (bcrypt), token creation, and decoding. (Completed)
- **deps.py created**: Added FastAPI database session, current active user resolving, role checking (RBAC), and Redis-backed rate limiting (fail-open). (Completed)
- **auth.py endpoints created**: Form-based login, JSON-based login, `/me`, and mock RBAC endpoints (`admin-only`, `operations-only`). (Completed)
- **router.py updated**: Registered auth router under `/auth` prefix. (Completed)
- **test_auth.py created**: Wrote 6 async test cases covering the entire authentication, authorization, and rate limiting logic. (Completed)
- **conftest.py updated**: Redefined `event_loop` fixture as session-scoped to resolve event loop conflicts. (Completed)
- **Tests verification**: Run `docker compose exec backend pytest` and passed all 8 tests successfully. (Completed)
- **OpenAPI verification**: Verified routes show up in `/openapi.json` correctly. (Completed)
