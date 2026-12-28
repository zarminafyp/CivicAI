"""Central API v1 router registry."""

from fastapi import APIRouter

from app.api.v1 import (
    admin_analytics,
    admin_complaints,
    admin_duplicates,
    admin_officers,
    admin_reports,
    auth,
    categories,
    complaints,
    departments,
    health,
    locations,
    notifications,
    users,
)

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(departments.router)
api_router.include_router(categories.router)
api_router.include_router(locations.router)
api_router.include_router(complaints.router)
api_router.include_router(admin_complaints.router)
api_router.include_router(admin_officers.router)
api_router.include_router(admin_duplicates.router)
api_router.include_router(admin_reports.router)
api_router.include_router(notifications.router)
api_router.include_router(admin_analytics.router)
