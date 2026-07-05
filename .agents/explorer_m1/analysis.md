# Milestone 1 Analysis: Scaffolding & Docker Setup

This document presents the detailed architectural design, folder structure, and Docker configurations for **AutoLand AI**. This monorepo scaffold forms the foundation for the subsequent database schemas, backend development, and frontend dashboard.

---

## 1. Monorepo Folder Structure

The AutoLand AI project is structured as a monorepo under the `autoland-ai` directory. The structure separates the backend FastAPI code (reused for the Celery worker) from the frontend Next.js application, with common files at the root.

```
c:\Mine\code\Interview\AutoLand\autoland-ai\
├── docker-compose.yml             # Docker compose file orchestration
├── .gitignore                     # Git ignore rules for node_modules, virtualenvs, DBs
├── .env.example                   # Template env file for local environment config
├── README.md                      # Setup and usage guide
├── backend/                       # FastAPI application & Celery workers
│   ├── Dockerfile                 # Docker image blueprint for backend/worker
│   ├── requirements.txt           # Python application dependencies
│   ├── alembic.ini                # Alembic migration configuration
│   ├── start.sh                   # Startup shell script (migration + uvicorn)
│   ├── alembic/                   # Database migrations directory
│   │   ├── env.py                 # Async migration context script
│   │   ├── readme                 # Default Alembic text
│   │   ├── script.py.mako         # Migration script template
│   │   └── versions/              # Migration scripts (empty initially)
│   └── app/                       # FastAPI codebase
│       ├── __init__.py
│       ├── main.py                # Main application entry point (health check, routes)
│       ├── core/                  # Settings, config, security, and Celery setup
│       │   ├── __init__.py
│       │   ├── config.py          # Settings management via Pydantic Settings
│       │   └── security.py        # JWT and hashing utility functions
│       ├── db/                    # SQL Alchemy models, session, and configurations
│       │   ├── __init__.py
│       │   ├── session.py         # Async database engine & sessionmaker
│       │   └── base.py            # Imports all models for Alembic autogenerate
│       ├── api/                   # API Routers and endpoints
│       │   ├── __init__.py
│       │   ├── router.py          # Main v1 router aggregating all endpoints
│       │   └── endpoints/
│       │       ├── __init__.py
│       │       └── health.py      # Health check router
│       ├── agents/                # LangGraph agents directory
│       │   ├── __init__.py
│       │   └── state.py           # Shared agent state definition
│       ├── tasks/                 # Celery background tasks
│       │   ├── __init__.py
│       │   └── celery_app.py      # Celery application initialization
│       └── tests/                 # Unit and integration tests (Pytest)
│           ├── __init__.py
│           ├── conftest.py        # Shared test fixtures (DB session, test client)
│           └── test_health.py     # Health check API unit tests
├── frontend/                      # Next.js 14 App Router application
│   ├── Dockerfile                 # Docker image blueprint for Next.js
│   ├── package.json               # Frontend package dependencies & scripts
│   ├── tsconfig.json              # TypeScript compilation config
│   ├── tailwind.config.ts         # Tailwind utility styling config
│   ├── postcss.config.js          # PostCSS configurations for Tailwind
│   ├── next.config.mjs            # Next.js optimization and env configs
│   ├── app/                       # Dashboard page routes (App Router)
│   │   ├── layout.tsx             # Main dashboard layout
│   │   ├── page.tsx               # Dashboard main home page
│   │   └── globals.css            # Tailwind directives and custom variables
│   ├── components/                # Custom React components (shadcn/ui placeholders)
│   │   ├── ui/                    # Base UI components (buttons, input, tables)
│   │   └── dashboard/             # Dashboard-specific elements
│   ├── lib/                       # API clients, axios configurations, utils
│   │   └── api.ts                 # Axios API fetch client wrapper
│   └── __tests__/                 # Frontend unit tests (Jest & Testing Library)
│       └── dashboard.test.tsx     # Dashboard home page unit test
└── scripts/
    └── seed_data.py               # Seeding script to inject 5,000 synthetic records
```

---

## 2. Docker Compose Orchestration

A single `docker-compose.yml` file is configured to run all components locally. It exposes correct ports, configures network isolation, maps volumes for persistent data/live reloading, and uses health checks to coordinate startup order.

### `docker-compose.yml`
```yaml
version: '3.8'

services:
  db:
    image: pgvector/pgvector:16-pgdg
    container_name: autoland_db
    restart: always
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgrespassword
      POSTGRES_DB: autoland
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres -d autoland"]
      interval: 5s
      timeout: 5s
      retries: 5
    networks:
      - autoland_network

  redis:
    image: redis:7-alpine
    container_name: autoland_redis
    restart: always
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 5s
      retries: 5
    networks:
      - autoland_network

  backend:
    build:
      context: ./backend
      dockerfile: Dockerfile
    container_name: autoland_backend
    restart: always
    command: /app/start.sh
    ports:
      - "8000:8000"
    volumes:
      - ./backend:/app
    environment:
      - PROJECT_NAME=AutoLand AI
      - DATABASE_URL=postgresql+asyncpg://postgres:postgrespassword@db:5432/autoland
      - REDIS_URL=redis://redis:6379/0
      - CORS_ORIGINS=["http://localhost:3000"]
    depends_on:
      db:
        condition: service_healthy
      redis:
        condition: service_healthy
    networks:
      - autoland_network

  celery_worker:
    build:
      context: ./backend
      dockerfile: Dockerfile
    container_name: autoland_celery_worker
    restart: always
    command: celery -A app.tasks.celery_app.celery worker --loglevel=info
    volumes:
      - ./backend:/app
    environment:
      - DATABASE_URL=postgresql+asyncpg://postgres:postgrespassword@db:5432/autoland
      - REDIS_URL=redis://redis:6379/0
    depends_on:
      db:
        condition: service_healthy
      redis:
        condition: service_healthy
    networks:
      - autoland_network

  frontend:
    build:
      context: ./frontend
      dockerfile: Dockerfile
    container_name: autoland_frontend
    restart: always
    ports:
      - "3000:3000"
    volumes:
      - ./frontend:/app
      - /app/node_modules
    environment:
      - NEXT_PUBLIC_API_URL=http://localhost:8000
    depends_on:
      - backend
    networks:
      - autoland_network

  pgadmin:
    image: dpage/pgadmin4:8
    container_name: autoland_pgadmin
    restart: always
    ports:
      - "5050:80"
    environment:
      PGADMIN_DEFAULT_EMAIL: admin@autoland.ai
      PGADMIN_DEFAULT_PASSWORD: adminpassword
    depends_on:
      db:
        condition: service_healthy
    networks:
      - autoland_network

volumes:
  postgres_data:
  redis_data:

networks:
  autoland_network:
    driver: bridge
```

---

## 3. Dockerfiles and Dependencies

### 3.1 Backend Dockerfile
The backend image supports both running the FastAPI app and running the Celery worker. Dev mounts are configured in `docker-compose` to support live reloading without rebuilding the image.

```dockerfile
# backend/Dockerfile
FROM python:3.11-slim

# Prevent writing pyc files and buffer stdout/stderr
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

# Install system utilities & PostgreSQL dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    libpq-dev \
    curl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy dependency specification and install
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir -r requirements.txt

# Copy all source files
COPY . .

# Set execution rights on startup scripts
RUN chmod +x start.sh

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

### 3.2 Backend Dependencies (`backend/requirements.txt`)
Contains all packages required to implement FastAPI, database async integrations, Celery worker, LangGraph, and pytest suites.
```
# FastAPI & Server
fastapi==0.111.0
uvicorn==0.30.1
pydantic==2.7.4
pydantic-settings==2.3.3
python-multipart==0.0.9

# Database & Migrations
SQLAlchemy==2.0.31
alembic==1.13.1
asyncpg==0.29.0
psycopg2-binary==2.9.9
pgvector==0.2.5

# Task Queue
celery==5.4.0
redis==5.0.6

# Security & Authentication
python-jose[cryptography]==3.3.0
passlib[bcrypt]==1.7.4

# LangGraph AI Agents
langgraph==0.1.4
langchain==0.2.5
langchain-core==0.2.9
langchain-openai==0.1.8

# Testing
pytest==8.2.2
pytest-asyncio==0.23.7
httpx==0.27.0
```

### 3.3 Frontend Dockerfile
```dockerfile
# frontend/Dockerfile
FROM node:18-alpine

ENV PORT=3000
ENV NODE_ENV=development

WORKDIR /app

# Install dependencies based on preferred package manager
COPY package.json package-lock.json* ./
RUN npm install

# Copy application files
COPY . .

EXPOSE 3000

CMD ["npm", "run", "dev"]
```

### 3.4 Frontend Dependencies (`frontend/package.json`)
```json
{
  "name": "autoland-frontend",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "next dev -p 3000",
    "build": "next build",
    "start": "next start",
    "lint": "next lint",
    "test": "jest",
    "test:watch": "jest --watch"
  },
  "dependencies": {
    "next": "^14.2.4",
    "react": "^18.3.1",
    "react-dom": "^18.3.1",
    "lucide-react": "^0.395.0",
    "recharts": "^2.12.7",
    "axios": "^1.7.2",
    "clsx": "^2.1.1",
    "tailwind-merge": "^2.3.0",
    "tailwindcss-animate": "^1.0.7",
    "@radix-ui/react-dialog": "^1.0.5",
    "@radix-ui/react-dropdown-menu": "^2.0.6",
    "@radix-ui/react-slot": "^1.0.2",
    "class-variance-authority": "^0.7.0"
  },
  "devDependencies": {
    "typescript": "^5.4.5",
    "@types/node": "^20.14.8",
    "@types/react": "^18.3.3",
    "@types/react-dom": "^18.3.0",
    "postcss": "^8.4.38",
    "tailwindcss": "^3.4.4",
    "autoprefixer": "^10.4.19",
    "jest": "^29.7.0",
    "jest-environment-jsdom": "^29.7.0",
    "@testing-library/react": "^16.0.0",
    "@testing-library/jest-dom": "^6.4.6",
    "eslint": "^8.57.0",
    "eslint-config-next": "^14.2.4"
  }
}
```

---

## 4. FastAPI Backend Setup & Alembic Configuration

### 4.1 FastAPI Entrypoint (`backend/app/main.py`)
Configures CORS headers to allow connection from the Next.js development server (typically port 3000) and exposes the `/health` endpoint directly on the FastAPI instance.

```python
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.router import api_router
from app.core.config import settings

app = FastAPI(
    title=settings.PROJECT_NAME,
    description="Backend API for AutoLand AI customer operations platform",
    version="1.0.0",
)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=[str(origin).rstrip("/") for origin in settings.CORS_ORIGINS],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Core Health Check endpoint
@app.get("/health", tags=["Health"])
async def health_check():
    """
    Service health check endpoint.
    Returns 200 OK with status and service metrics.
    """
    return {
        "status": "ok",
        "service": settings.PROJECT_NAME,
        "database": "connected"  # Real DB connection test will be implemented in M2
    }

# Main routing hierarchy
app.include_router(api_router, prefix="/api/v1")
```

### 4.2 Core Configuration (`backend/app/core/config.py`)
Uses `pydantic-settings` to define runtime settings loaded from env files and system variables.
```python
from typing import List, Union
from pydantic import AnyHttpUrl, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
import json

class Settings(BaseSettings):
    PROJECT_NAME: str = "AutoLand AI"
    CORS_ORIGINS: List[Union[AnyHttpUrl, str]] = ["http://localhost:3000"]

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def assemble_cors_origins(cls, v: Union[str, List[str]]) -> Union[List[str], str]:
        if isinstance(v, str) and not v.startswith("["):
            return [i.strip() for i in v.split(",")]
        elif isinstance(v, (list, str)):
            return v
        raise ValueError(v)

    # Database & Redis Settings
    DATABASE_URL: str = "postgresql+asyncpg://postgres:postgrespassword@db:5432/autoland"
    REDIS_URL: str = "redis://redis:6379/0"

    model_config = SettingsConfigDict(
        env_file=".env",
        case_sensitive=True,
        extra="ignore"
    )

settings = Settings()
```

### 4.3 Database Session (`backend/app/db/session.py`)
Configures the async database engine using SQLAlchemy 2.0 asyncpg wrapper.
```python
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from app.core.config import settings

# Engine configuration
engine = create_async_engine(
    settings.DATABASE_URL,
    echo=False,
    future=True,
    pool_pre_ping=True
)

# Async session maker
SessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False
)

# Dependency to yield database session
async def get_db() -> AsyncSession:
    async with SessionLocal() as session:
        try:
            yield session
        finally:
            await session.close()
```

### 4.4 Router Aggregate (`backend/app/api/router.py`)
Defines the structure for endpoints.
```python
from fastapi import APIRouter
from app.api.endpoints import health

api_router = APIRouter()
api_router.include_router(health.router, prefix="/health", tags=["Health"])
```

### 4.5 Health Endpoints (`backend/app/api/endpoints/health.py`)
```python
from fastapi import APIRouter

router = APIRouter()

@router.get("")
async def get_health():
    return {"status": "healthy"}
```

### 4.6 Alembic Async Migration Environment (`backend/alembic/env.py`)
Alembic must use `asyncpg` to connect and execute migrations asynchronously.
```python
import asyncio
from logging.config import fileConfig
from sqlalchemy import pool
from sqlalchemy.ext.asyncio import async_engine_from_config
from alembic import context

# Core app configuration imports
from app.core.config import settings
from app.db.base import Base

config = context.config

# Overwrite sqlalchemy.url dynamically using settings configuration
config.set_main_option("sqlalchemy.url", settings.DATABASE_URL)

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata

def run_migrations_offline() -> None:
    url = config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )
    with context.begin_transaction():
        context.run_migrations()

def do_run_migrations(connection) -> None:
    context.configure(connection=connection, target_metadata=target_metadata)
    with context.begin_transaction():
        context.run_migrations()

async def run_migrations_online() -> None:
    # Build engine config using alembic.ini values overriding with DATABASE_URL
    configuration = config.get_section(config.config_ini_section, {})
    configuration["sqlalchemy.url"] = settings.DATABASE_URL
    
    connectable = async_engine_from_config(
        configuration,
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    async with connectable.connect() as connection:
        await connection.run_sync(do_run_migrations)

    await connectable.dispose()

if context.is_offline_mode():
    run_migrations_offline()
else:
    asyncio.run(run_migrations_online())
```

### 4.7 Startup Script (`backend/start.sh`)
This script waits for PostgreSQL to be healthy, executes Alembic migrations to upgrade the schema to `head`, and launches Uvicorn.
```bash
#!/bin/bash

# Exit immediately if a command exits with a non-zero status
set -e

echo "Running migrations..."
alembic upgrade head

echo "Starting FastAPI server..."
exec uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

---

## 5. Next.js 14 Frontend Setup

### 5.1 Root Layout (`frontend/app/layout.tsx`)
Initial layout using Tailwind to format the dashboard layout.
```tsx
import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "AutoLand AI Dashboard",
  description: "Customer Operations and Landscaping Management Dashboard",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${inter.className} min-h-screen bg-slate-50 text-slate-900`}>
        {children}
      </body>
    </html>
  );
}
```

### 5.2 Initial Page (`frontend/app/page.tsx`)
A minimal landing dashboard page demonstrating connectivity to the FastAPI `/health` endpoint.
```tsx
"use client";

import { useEffect, useState } from "react";

export default function Home() {
  const [backendHealth, setBackendHealth] = useState<string>("Checking...");

  useEffect(() => {
    fetch(process.env.NEXT_PUBLIC_API_URL ? `${process.env.NEXT_PUBLIC_API_URL}/health` : "http://localhost:8000/health")
      .then((res) => res.json())
      .then((data) => setBackendHealth(`${data.service} is: ${data.status.toUpperCase()}`))
      .catch(() => setBackendHealth("Disconnected / Error"));
  }, []);

  return (
    <main className="flex flex-col items-center justify-center min-h-screen p-24">
      <div className="z-10 w-full max-w-5xl items-center justify-between font-mono text-sm lg:flex">
        <h1 className="text-4xl font-bold mb-4">AutoLand AI Monorepo Scaffold</h1>
        <p className="bg-slate-100 p-4 rounded border">
          Backend connection status: <span className="font-bold text-green-600">{backendHealth}</span>
        </p>
      </div>
    </main>
  );
}
```

### 5.3 Global Styles (`frontend/app/globals.css`)
```css
@tailwind base;
@tailwind components;
@tailwind utilities;

@layer base {
  :root {
    --background: 0 0% 100%;
    --foreground: 222.2 47.4% 11.2%;
  }
}
```

---

## 6. Implementation Strategy & Next Steps

This plan guides the **Implementer** to execute Milestone 1:

1. **Folder Scaffolding**: Create the folders matching the layout. Add placeholder files (`__init__.py`).
2. **Requirements & Packages**: Write `requirements.txt` and `package.json` to their respective directories.
3. **Environment Setup**: Write `.env.example` at the root and copy it to `.env` inside `backend/` and `frontend/` as appropriate.
4. **FastAPI Scaffolding**: Write `main.py`, `config.py`, and endpoints.
5. **Alembic Initialization**: Run `alembic init alembic` inside `backend/` and replace `alembic.ini` and `alembic/env.py` with the async configurations detailed above.
6. **Next.js Scaffolding**: Set up files in `frontend/app`.
7. **Docker Compose Launch**: Place `docker-compose.yml` in the root (`autoland-ai`) and execute `docker compose up --build -d` to compile and launch.
8. **Verification**: Access `http://localhost:8000/health` (FastAPI health check) and `http://localhost:3000` (Next.js dashboard) to confirm successful deployment.
