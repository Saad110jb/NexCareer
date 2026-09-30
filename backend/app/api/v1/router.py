# backend/app/api/v1/router.py
"""
NexCareer — API v1 router aggregator.

All sub-routers are included here. Phase 1 only registers health.
Additional routers added in subsequent phases.
"""
from __future__ import annotations

from fastapi import APIRouter

from app.api.v1.access import router as access_router
from app.api.v1.admin_users import router as admin_users_router
from app.api.v1.auth import router as auth_router
from app.api.v1.health import router as health_router

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(health_router)
api_router.include_router(auth_router)
api_router.include_router(access_router)
api_router.include_router(admin_users_router)
