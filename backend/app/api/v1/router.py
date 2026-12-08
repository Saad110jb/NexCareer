# backend/app/api/v1/router.py
"""
NexCareer — API v1 router aggregator.

All sub-routers are included here. Phase 1 only registers health.
Additional routers added in subsequent phases.
"""
from __future__ import annotations

from fastapi import APIRouter

from app.api.v1.access import router as access_router
from app.api.v1.admin_catalog import router as admin_catalog_router
from app.api.v1.admin_questions import router as admin_questions_router
from app.api.v1.admin_syllabus import router as admin_syllabus_router
from app.api.v1.admin_users import router as admin_users_router
from app.api.v1.assessments import router as assessments_router
from app.api.v1.auth import router as auth_router
from app.api.v1.counselor import router as counselor_router
from app.api.v1.counselor_collaboration import router as counselor_collaboration_router
from app.api.v1.enrollments import router as enrollments_router
from app.api.v1.external_courses import router as external_courses_router
from app.api.v1.health import router as health_router
from app.api.v1.market import router as market_router
from app.api.v1.predictions import router as predictions_router
from app.api.v1.profiles import router as profiles_router
from app.api.v1.realtime import router as realtime_router
from app.api.v1.recommendations import router as recommendations_router
from app.api.v1.search import router as search_router
from app.api.v1.skill_gap import router as skill_gap_router
from app.api.v1.superadmin_ai import router as superadmin_ai_router
from app.api.v1.superadmin_scraper import router as superadmin_scraper_router
from app.api.v1.superadmin_system import router as superadmin_system_router
from app.api.v1.tasks import router as tasks_router

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(health_router)
api_router.include_router(auth_router)
api_router.include_router(access_router)
api_router.include_router(admin_users_router)
api_router.include_router(admin_catalog_router)
api_router.include_router(admin_syllabus_router)
api_router.include_router(tasks_router)
api_router.include_router(profiles_router)
api_router.include_router(predictions_router)
api_router.include_router(market_router)
api_router.include_router(skill_gap_router)
api_router.include_router(recommendations_router)
api_router.include_router(search_router)
api_router.include_router(enrollments_router)
api_router.include_router(external_courses_router)
api_router.include_router(assessments_router)
api_router.include_router(admin_questions_router)
api_router.include_router(counselor_router)
api_router.include_router(counselor_collaboration_router)
api_router.include_router(realtime_router)
api_router.include_router(superadmin_ai_router)
api_router.include_router(superadmin_scraper_router)
api_router.include_router(superadmin_system_router)

