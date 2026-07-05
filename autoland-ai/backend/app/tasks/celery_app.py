from celery import Celery
from app.core.config import settings

celery = Celery(
    "autoland_tasks",
    broker=settings.REDIS_URL,
    backend=settings.REDIS_URL,
)

celery.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_track_started=True,
)

from celery.schedules import crontab

celery.conf.beat_schedule = {
    "weekly-operations-report-scheduler": {
        "task": "app.tasks.async_tasks.generate_weekly_report",
        "schedule": crontab(day_of_week=1, hour=0, minute=0),
    }
}

# Optional auto-discovery of tasks
celery.autodiscover_tasks(["app"])

