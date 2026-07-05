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
        if isinstance(v, str):
            if v.startswith("["):
                try:
                    return json.loads(v)
                except Exception:
                    pass
            return [i.strip() for i in v.split(",")]
        elif isinstance(v, list):
            return v
        raise ValueError(v)

    # Database & Redis Settings
    DATABASE_URL: str = "postgresql+asyncpg://postgres:postgrespassword@db:5432/autoland"
    REDIS_URL: str = "redis://redis:6379/0"

    # JWT Settings - Fallback provided so build does not crash if missing from .env
    SECRET_KEY: str = "dummy_secret_key_for_local_demo"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30

    model_config = SettingsConfigDict(
        env_file=".env",
        case_sensitive=True,
        extra="ignore"
    )

settings = Settings()
