"""Pydantic schemas for Pakistan-scoped OpenStreetMap geocoding and reverse-geocoding proxy."""

from typing import Optional

from pydantic import BaseModel, Field


class LocationSuggestion(BaseModel):
    """Single geocoded Pakistan address/landmark suggestion."""

    display_name: str
    short_label: str
    latitude: float
    longitude: float
    city: Optional[str] = None
    district: Optional[str] = None
    province: Optional[str] = None
    category: Optional[str] = None
    osm_type: Optional[str] = None


class LocationSearchResponse(BaseModel):
    """Response payload for forward address/landmark autocomplete searches."""

    available: bool
    query: str
    items: list[LocationSuggestion] = Field(default_factory=list)
    cached: bool = False
    message: Optional[str] = None


class ReverseGeocodeResponse(BaseModel):
    """Response payload for coordinate-to-address reverse geocoding."""

    available: bool
    latitude: float
    longitude: float
    display_name: Optional[str] = None
    suggested_address: Optional[str] = None
    city: Optional[str] = None
    district: Optional[str] = None
    province: Optional[str] = None
    cached: bool = False
    message: Optional[str] = None
