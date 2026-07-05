#!/bin/bash

# Exit immediately if a command exits with a non-zero status
set -e

export PYTHONPATH=/app

echo "Running migrations..."
alembic upgrade head

echo "Starting FastAPI server..."
exec uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
