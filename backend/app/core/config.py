"""
NexCareer Backend — Pydantic Settings.

Central configuration loaded from environment variables.
All settings from Section 4 of the spec are defined here.
"""
from __future__ import annotations

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    """Application settings loaded from env / .env file."""

    LOCAL_DEV: bool = False

    # ── MongoDB ──────────────────────────────────────────
    MONGO_URI: str = "mongodb://mongo:27017"
    MONGO_DB: str = "nexcareer"

    # ── Redis ────────────────────────────────────────────
    REDIS_URL: str = "redis://redis:6379/0"

    # ── JWT ──────────────────────────────────────────────
    JWT_SECRET: str = "change-me"
    JWT_ALG: str = "HS256"
    ACCESS_TTL_MIN: int = 15
    REFRESH_TTL_DAYS: int = 7

    ALLOWED_EMAIL_DOMAINS: str = "nu.edu.pk,isb.nu.edu.pk,cfd.nu.edu.pk,chiniot.nu.edu.pk"

    @property
    def allowed_domains(self) -> list[str]:
        """Parse comma-separated domain list."""
        return [d.strip() for d in self.ALLOWED_EMAIL_DOMAINS.split(",") if d.strip()]

    # ── Super Admin (seeded) ─────────────────────────────
    SUPER_ADMIN_EMAIL: str = "superadmin@nu.edu.pk"
    SUPER_ADMIN_PASSWORD: str = "change-me"

    # ── AI Engine ────────────────────────────────────────
    AI_ENGINE_URL: str = "http://127.0.0.1:8001"
    AI_TIMEOUT_S: int = 8
    AI_RETRIES: int = 2
    AI_INTERNAL_KEY: str = "change-me"

    # ── Vector Search ────────────────────────────────────
    VECTOR_BACKEND: str = "local"  # "local" | "atlas"
    ATLAS_VECTOR_INDEX: str = ""

    # ── SMTP ─────────────────────────────────────────────
    SMTP_HOST: str = "mailhog"
    SMTP_PORT: int = 1025
    SMTP_USER: str = ""
    SMTP_PASS: str = ""
    SMTP_FROM: str = "noreply@nexcareer.nu.edu.pk"

    # ── Scraper ──────────────────────────────────────────
    SCRAPER_LINKEDIN_ENABLED: bool = False
    SCRAPER_ROZEE_ENABLED: bool = True
    SCRAPER_MIN_INTERVAL_MIN: int = 360
    SCRAPER_PROXY_LIST: str = ""

    # ── External Courses ─────────────────────────────────
    COURSERA_API_KEY: str = ""
    UDEMY_CLIENT_ID: str = ""
    UDEMY_CLIENT_SECRET: str = ""
    EXTERNAL_COURSE_CACHE_TTL_H: int = 24

    # ── Sandbox ──────────────────────────────────────────
    SANDBOX_URL: str = "http://sandbox-runner:8080"
    SANDBOX_TIMEOUT_S: int = 5
    SANDBOX_MEM_MB: int = 128

    # ── Uploads ──────────────────────────────────────────
    MAX_UPLOAD_MB: int = 10
    UPLOAD_DIR: str = "uploads"

    # ── Logging ──────────────────────────────────────────
    LOG_LEVEL: str = "INFO"

    # ── CORS ─────────────────────────────────────────────
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000"

    @property
    def cors_origins(self) -> list[str]:
        """Parse comma-separated CORS origins."""
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    # ── Security ─────────────────────────────────────────
    ACCOUNT_LOCK_THRESHOLD: int = 5
    ACCOUNT_LOCK_MIN: int = 15

    # ── ML Training ──────────────────────────────────────
    MODEL_MIN_TRAIN_ROWS: int = 500
    MODEL_MIN_ACCURACY_DELTA: float = -0.02

    # ── Assessments ──────────────────────────────────────
    PROFICIENCY_THRESHOLD: int = 60
    RETAKE_COOLDOWN_MIN: int = 0

    # ── Quiz ─────────────────────────────────────────────
    QUIZ_LLM_PROVIDER: str = ""
    AUTO_APPROVE_RAG: bool = False

    # ── Drift ────────────────────────────────────────────
    AUTO_RETRAIN_ON_DRIFT: bool = False

    # ── Field Encryption ─────────────────────────────────
    FIELD_ENCRYPTION_KEY: str = "change-me"

    model_config = {"env_file": ".env", "env_file_encoding": "utf-8", "extra": "ignore"}


# Singleton — import this everywhere
settings = Settings()
if settings.LOCAL_DEV:
    settings.VECTOR_BACKEND = "local"
