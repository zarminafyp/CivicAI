"""In-app notification endpoints for authenticated Citizens, Officers, and Admins."""

from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user
from app.core.database import get_db
from app.models.user import User
from app.schemas.notification import (
    MarkAllNotificationsReadResponse,
    NotificationListResponse,
    NotificationResponse,
    UnreadNotificationCountResponse,
)
from app.services import notification_service

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get(
    "",
    response_model=NotificationListResponse,
    status_code=status.HTTP_200_OK,
    summary="List authenticated user's notifications",
)
def list_my_notifications(
    is_read: Optional[bool] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> NotificationListResponse:
    """List paginated notifications belonging to the authenticated user (newest first)."""
    items, total, unread_count = notification_service.list_user_notifications(
        db=db,
        user_id=current_user.id,
        is_read=is_read,
        page=page,
        page_size=page_size,
    )
    return NotificationListResponse(
        items=[NotificationResponse.model_validate(item) for item in items],
        total=total,
        page=page,
        page_size=page_size,
        unread_count=unread_count,
    )


@router.get(
    "/unread-count",
    response_model=UnreadNotificationCountResponse,
    status_code=status.HTTP_200_OK,
    summary="Get unread notification count for authenticated user",
)
def get_unread_notification_count(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UnreadNotificationCountResponse:
    """Return the authenticated user's unread notification count."""
    count = notification_service.get_unread_count(db, current_user.id)
    return UnreadNotificationCountResponse(unread_count=count)


@router.patch(
    "/read-all",
    response_model=MarkAllNotificationsReadResponse,
    status_code=status.HTTP_200_OK,
    summary="Mark all notifications as read for authenticated user",
)
def mark_all_notifications_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MarkAllNotificationsReadResponse:
    """Mark all unread notifications belonging to the authenticated user as read."""
    updated_count = notification_service.mark_all_notifications_read(db, current_user.id)
    return MarkAllNotificationsReadResponse(updated_count=updated_count)


@router.patch(
    "/{notification_id}/read",
    response_model=NotificationResponse,
    status_code=status.HTTP_200_OK,
    summary="Mark a single owned notification as read",
)
def mark_notification_read(
    notification_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> NotificationResponse:
    """Mark a single notification as read (privacy-safe 404 if missing or unowned)."""
    notification = notification_service.mark_notification_read(
        db=db,
        notification_id=notification_id,
        user_id=current_user.id,
    )
    return NotificationResponse.model_validate(notification)
