# AutoLand AI Monorepo Scaffold

Welcome to the **AutoLand AI** project monorepo. This repository contains the backend FastAPI application and the frontend Next.js 14 dashboard, fully integrated with celery worker, PostgreSQL (pgvector), and Redis.

## Project Structure

```
autoland-ai/
├── docker-compose.yml             # Docker Compose orchestration
├── .gitignore                     # Git ignore file
├── .env.example                   # Environment configuration example
├── README.md                      # This readme
├── backend/                       # FastAPI application & Celery workers
│   ├── Dockerfile                 # Backend Docker configuration
│   ├── requirements.txt           # Python backend dependencies
│   ├── alembic.ini                # Database migration settings
│   ├── start.sh                   # Backend start script
│   └── app/                       # FastAPI app source code
└── frontend/                      # Next.js 14 App Router frontend
    ├── Dockerfile                 # Frontend Docker configuration
    ├── package.json               # Frontend dependencies & scripts
    └── app/                       # App Router views & components
```

## Spin up Development Environment

To start all services locally, copy the example environment configuration:

```bash
cp .env.example .env
```

Then run the Docker Compose build and start command:

```bash
docker compose up --build -d
```

## Verification

Check the services:

- **FastAPI Backend (API)**: [http://localhost:8000/health](http://localhost:8000/health) or [http://localhost:8000/api/v1/health](http://localhost:8000/api/v1/health)
- **API Documentation (Swagger UI)**: [http://localhost:8000/docs](http://localhost:8000/docs)
- **API Documentation (ReDoc)**: [http://localhost:8000/redoc](http://localhost:8000/redoc)
- **Next.js Frontend (Dashboard)**: [http://localhost:3000](http://localhost:3000)
- **PgAdmin Dashboard**: [http://localhost:5050](http://localhost:5050) (Credentials: `admin@autoland.ai` / `adminpassword`)

## Testing

Run the end-to-end and unit test suite via docker compose:
```bash
docker compose exec backend pytest
```
