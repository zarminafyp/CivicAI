"""Shared Pydantic response schemas used across endpoints."""

from typing import Generic, Optional, TypeVar

from pydantic import BaseModel

T = TypeVar("T")


class APIResponse(BaseModel, Generic[T]):
    """Standard success response envelope."""

    success: bool = True
    message: str
    data: Optional[T] = None


class HealthResponse(BaseModel):
    """Health check response payload."""

    status: str
    app_name: str
    version: str
    environment: str
    database: str
