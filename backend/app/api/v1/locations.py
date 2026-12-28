"""Authenticated Pakistan location search and reverse-geocoding endpoints."""

import math

from typing import Optional

from fastapi import APIRouter, Depends, Query, status

from app.api.dependencies import get_current_user
from app.core.exceptions import AppException
from app.models.user import User
from app.schemas.location import LocationSearchResponse, ReverseGeocodeResponse
from app.services import geocoding_service

router = APIRouter(prefix="/locations", tags=["Locations & Geocoding"])


@router.get(
    "/search",
    response_model=LocationSearchResponse,
    status_code=status.HTTP_200_OK,
    summary="Search Pakistani addresses, areas, streets, and landmarks via cached OSM proxy",
)
def search_locations(
    q: str = Query(min_length=2, max_length=120),
    limit: int = Query(default=6, ge=1, le=10),
    city: Optional[str] = Query(default=None, max_length=80),
    province: Optional[str] = Query(default=None, max_length=80),
    lat: Optional[float] = Query(default=None, ge=-90.0, le=90.0),
    lng: Optional[float] = Query(default=None, ge=-180.0, le=180.0),
    current_user: User = Depends(get_current_user),
) -> LocationSearchResponse:
    """Return cached Pakistan-scoped address suggestions for complaint location pinning."""
    _ = current_user
    if (lat is not None and not math.isfinite(lat)) or (
        lng is not None and not math.isfinite(lng)
    ):
        raise AppException(
            "Location bias coordinates must be finite numbers.",
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            error_code="VALIDATION_ERROR",
        )
    result = geocoding_service.search_pakistan_locations(
        query=q,
        limit=limit,
        city=city,
        province=province,
        lat=lat,
        lng=lng,
    )
    return LocationSearchResponse.model_validate(result)


@router.get(
    "/reverse",
    response_model=ReverseGeocodeResponse,
    status_code=status.HTTP_200_OK,
    summary="Reverse-geocode selected map coordinates into a suggested address",
)
def reverse_location(
    latitude: float = Query(ge=-90.0, le=90.0),
    longitude: float = Query(ge=-180.0, le=180.0),
    current_user: User = Depends(get_current_user),
) -> ReverseGeocodeResponse:
    """Look up a readable street/area suggestion for pinned coordinates."""
    _ = current_user
    if not (math.isfinite(latitude) and math.isfinite(longitude)) or (latitude == 0.0 and longitude == 0.0):
        raise AppException(
            "Valid non-zero finite coordinates are required.",
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            error_code="VALIDATION_ERROR",
        )
    result = geocoding_service.reverse_geocode_location(latitude=latitude, longitude=longitude)
    return ReverseGeocodeResponse.model_validate(result)
