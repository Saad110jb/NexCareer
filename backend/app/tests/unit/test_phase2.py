from __future__ import annotations

from fastapi.routing import APIRoute

from app.core.deps import get_current_user
from app.core.internal import require_internal_network
from app.main import app


PUBLIC_PATHS = {
    "/api/v1/health/live",
    "/api/v1/health/ready",
    "/metrics",
    "/api/v1/auth/register",
    "/api/v1/auth/login",
    "/api/v1/auth/refresh",
    "/api/v1/auth/forgot-password",
    "/api/v1/auth/reset-password",
}


def _contains_current_user_dependency(dependant) -> bool:
    return any(
        dependency.call is get_current_user
        or _contains_current_user_dependency(dependency)
        for dependency in dependant.dependencies
    )


def test_every_protected_route_authenticates_current_user():
    routes = [route for route in app.routes if isinstance(route, APIRoute)]
    for route in routes:
        if route.path in PUBLIC_PATHS:
            continue
        assert _contains_current_user_dependency(route.dependant), (
            f"{','.join(sorted(route.methods or []))} {route.path} has no current-user dependency"
        )


def test_phase_two_routes_registered():
    routes = {
        (method, route.path)
        for route in app.routes
        if isinstance(route, APIRoute)
        for method in route.methods or []
    }
    assert ("POST", "/api/v1/auth/register") in routes
    assert ("POST", "/api/v1/access/authorized/bulk") in routes
    assert ("POST", "/api/v1/access/requests/{request_id}/approve") in routes
    assert ("POST", "/api/v1/admin/counselor-assignments") in routes


def test_metrics_route_is_restricted_to_internal_network():
    metrics_route = next(route for route in app.routes if getattr(route, "path", None) == "/metrics")
    assert any(dependency.call is require_internal_network for dependency in metrics_route.dependant.dependencies)