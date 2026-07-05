import asyncio
import sys
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy import text
from app.core.config import settings
from app.db.base import Base
import app.db.models

async def main():
    print("Connecting to database...")
    engine = create_async_engine(settings.DATABASE_URL)
    async with engine.connect() as conn:
        res = await conn.execute(text("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'"))
        tables = [row[0] for row in res.fetchall()]
        print("Found tables in public schema:")
        for t in sorted(tables):
            print(f" - {t}")
        
        expected_tables = {
            "users", "customers", "properties", "quotes", "jobs", "invoices",
            "email_messages", "ai_prompts", "agent_logs", "scheduling_slots",
            "documents", "audit_logs", "settings", "rate_limit_logs", "escalations"
        }
        missing = expected_tables - set(tables)
        if missing:
            print(f"ERROR: Missing tables: {missing}")
            sys.exit(1)
        else:
            print("SUCCESS: All 15 tables exist in the database.")
            
        res_ext = await conn.execute(text("SELECT extname FROM pg_extension WHERE extname = 'vector'"))
        exts = [row[0] for row in res_ext.fetchall()]
        if "vector" in exts:
            print("SUCCESS: vector extension is enabled.")
        else:
            print("ERROR: vector extension is NOT enabled.")
            sys.exit(1)
            
    await engine.dispose()

if __name__ == "__main__":
    asyncio.run(main())
