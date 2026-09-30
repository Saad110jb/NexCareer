# backend/app/api/v1/router.py
"""
NexCareer — API v1 router aggregator.

All sub-routers are included here. Phase 1 only registers health.
Additional routers added in subsequent phases.
"""
from __future__ import annotations

from fastapi import APIRouter

from app.api.v1.health import router as health_router

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(health_router)
