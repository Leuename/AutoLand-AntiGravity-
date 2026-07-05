# Progress Tracker

Last visited: 2026-07-03T20:41:30Z

- [x] Update `backend/app/db/base.py` to declare modern SQLAlchemy 2.0 Base class using `DeclarativeBase` <!-- id: 1 -->
- [x] Write 15 database models in `backend/app/db/models.py` <!-- id: 2 -->
- [x] Import `app.db.models` inside `backend/alembic/env.py` to ensure Alembic auto-discovery works <!-- id: 3 -->
- [x] Run command to generate migration: `docker compose exec backend alembic revision --autogenerate -m "initial_migration"` <!-- id: 4 -->
- [x] Modify the generated migration script to execute `op.execute("CREATE EXTENSION IF NOT EXISTS vector")` in upgrade/downgrade <!-- id: 5 -->
- [x] Apply migrations: `docker compose exec backend alembic upgrade head` <!-- id: 6 -->
- [x] Verify migrations and table existence with python script inside the container <!-- id: 7 -->
- [x] Write handoff report `handoff.md` <!-- id: 8 -->
