"""Cached, rate-limited OpenStreetMap Nominatim proxy scoped for Pakistan locations."""

import logging
import math
import re
import threading
import time
from typing import Any, Optional

import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)

_CACHE_LOCK = threading.Lock()
_RATE_LIMIT_LOCK = threading.Lock()
_CLIENT_LOCK = threading.Lock()
_LAST_UPSTREAM_CALL_MONO = 0.0
_MAX_CACHE_ENTRIES = 512

_SEARCH_CACHE: dict[tuple[Any, ...], tuple[float, dict[str, Any]]] = {}
_REVERSE_CACHE: dict[tuple[float, float], tuple[float, dict[str, Any]]] = {}
_HTTP_CLIENT: Optional[httpx.Client] = None

_LEADING_LANDMARK_PREFIX_RE = re.compile(
    r"^(?:near|opp\.?|opposite|behind|outside|in\s+front\s+of|next\s+to|beside|close\s+to|kareeb|qareeb|samne)\s+",
    flags=re.IGNORECASE,
)
_HOUSE_PLOT_PREFIX_RE = re.compile(
    r"\b(?:house|plot|flat|shop|h\.?|p\.?)\s*(?:no\.?|#)?\s*[a-z0-9\-/]+\s*,?\s*",
    flags=re.IGNORECASE,
)


def _get_http_client() -> httpx.Client:
    """Return a shared IPv4-preferred pooled HTTP client for Nominatim calls."""
    global _HTTP_CLIENT
    with _CLIENT_LOCK:
        if _HTTP_CLIENT is None or _HTTP_CLIENT.is_closed:
            # Prefer IPv4 to avoid Windows dual-stack IPv6 TLS handshake timeouts to Nominatim.
            transport = httpx.HTTPTransport(
                local_address="0.0.0.0",
                retries=1,
            )
            limits = httpx.Limits(
                max_connections=4,
                max_keepalive_connections=2,
                keepalive_expiry=30.0,
            )
            _HTTP_CLIENT = httpx.Client(
                timeout=settings.GEOCODING_TIMEOUT_SECONDS,
                follow_redirects=True,
                transport=transport,
                limits=limits,
                headers={
                    "User-Agent": settings.GEOCODING_USER_AGENT,
                    "Accept": "application/json",
                    "Accept-Language": "en,ur;q=0.5",
                },
            )
        return _HTTP_CLIENT


def clear_geocoding_cache() -> None:
    """Reset in-memory caches, rate limiter, and pooled client (primarily for tests)."""
    global _LAST_UPSTREAM_CALL_MONO, _HTTP_CLIENT
    with _CACHE_LOCK:
        _SEARCH_CACHE.clear()
        _REVERSE_CACHE.clear()
    with _RATE_LIMIT_LOCK:
        _LAST_UPSTREAM_CALL_MONO = 0.0
    with _CLIENT_LOCK:
        if _HTTP_CLIENT is not None and not _HTTP_CLIENT.is_closed:
            _HTTP_CLIENT.close()
        _HTTP_CLIENT = None


def _prune_cache(cache: dict[Any, tuple[float, dict[str, Any]]]) -> None:
    """Keep cache bounded by evicting the oldest entries when exceeding capacity."""
    if len(cache) < _MAX_CACHE_ENTRIES:
        return
    oldest_key = min(cache, key=lambda k: cache[k][0])
    cache.pop(oldest_key, None)


def _respect_rate_limit() -> None:
    """Enforce a polite minimum interval between uncached upstream Nominatim requests."""
    global _LAST_UPSTREAM_CALL_MONO
    interval = max(0.0, float(settings.GEOCODING_MIN_INTERVAL_SECONDS))
    with _RATE_LIMIT_LOCK:
        now = time.monotonic()
        elapsed = now - _LAST_UPSTREAM_CALL_MONO
        if _LAST_UPSTREAM_CALL_MONO > 0.0 and elapsed < interval:
            time.sleep(interval - elapsed)
        _LAST_UPSTREAM_CALL_MONO = time.monotonic()


def _extract_address_metadata(
    address_dict: Any,
    fallback_display: str,
) -> tuple[str, Optional[str], Optional[str], Optional[str]]:
    """Format concise <=255 char address label alongside city, district, and province."""
    if not isinstance(address_dict, dict):
        return fallback_display[:255], None, None, None

    street_part = (
        address_dict.get("road")
        or address_dict.get("pedestrian")
        or address_dict.get("residential")
        or address_dict.get("amenity")
        or address_dict.get("building")
        or address_dict.get("shop")
    )
    area_part = (
        address_dict.get("neighbourhood")
        or address_dict.get("suburb")
        or address_dict.get("city_district")
        or address_dict.get("quarter")
    )
    city = (
        address_dict.get("city")
        or address_dict.get("town")
        or address_dict.get("village")
        or address_dict.get("municipality")
    )
    district = address_dict.get("county") or address_dict.get("state_district")
    province = address_dict.get("state") or address_dict.get("region")

    segments: list[str] = []
    for part in (street_part, area_part, city, province):
        if isinstance(part, str):
            clean = part.strip()
            if clean and clean not in segments:
                segments.append(clean)

    short_label = ", ".join(segments) if segments else fallback_display
    if len(short_label) > 255:
        short_label = short_label[:252].rstrip(", ") + "..."

    return (
        short_label,
        city.strip() if isinstance(city, str) and city.strip() else None,
        district.strip() if isinstance(district, str) and district.strip() else None,
        province.strip() if isinstance(province, str) and province.strip() else None,
    )


def _nominatim_get(path: str, params: dict[str, Any]) -> Any:
    """Execute a rate-limited GET call to configured Nominatim provider with 1 transient retry."""
    base_url = settings.GEOCODING_PROVIDER_URL.rstrip("/")
    last_exc: Optional[Exception] = None
    for attempt in range(2):
        _respect_rate_limit()
        client = _get_http_client()
        try:
            response = client.get(
                f"{base_url}{path}",
                params=params,
                timeout=settings.GEOCODING_TIMEOUT_SECONDS,
            )
            response.raise_for_status()
            return response.json()
        except (httpx.ConnectTimeout, httpx.ConnectError, httpx.ReadTimeout) as exc:
            last_exc = exc
            # Reset potentially stale pooled socket before one retry.
            with _CLIENT_LOCK:
                if _HTTP_CLIENT is not None and not _HTTP_CLIENT.is_closed:
                    _HTTP_CLIENT.close()
                _HTTP_CLIENT = None
            if attempt == 0:
                continue
            raise
        except Exception:
            raise
    if last_exc is not None:
        raise last_exc
    return None


def _build_search_candidates(
    clean_query: str,
    city: Optional[str] = None,
    province: Optional[str] = None,
) -> list[str]:
    """Normalize whitespace/prepositions and add selected city/province context without fabricating."""
    stripped = _LEADING_LANDMARK_PREFIX_RE.sub("", clean_query).strip()
    if len(stripped) < 2:
        stripped = clean_query

    clean_city = " ".join(city.strip().split()) if isinstance(city, str) and city.strip() else None
    clean_province = (
        " ".join(province.strip().split())
        if isinstance(province, str) and province.strip()
        else None
    )

    candidates: list[str] = []

    def _add(val: str) -> None:
        normalized = " ".join(val.split())
        if len(normalized) >= 2 and normalized.lower() not in {c.lower() for c in candidates}:
            candidates.append(normalized)

    lower_stripped = stripped.lower()
    if clean_city and clean_city.lower() not in lower_stripped:
        _add(f"{stripped}, {clean_city}")
    elif clean_province and clean_province.lower() not in lower_stripped:
        _add(f"{stripped}, {clean_province}")
    else:
        _add(stripped)

    if stripped.lower() != clean_query.lower():
        _add(
            f"{clean_query}, {clean_city}"
            if clean_city and clean_city.lower() not in clean_query.lower()
            else clean_query
        )

    no_house = _HOUSE_PLOT_PREFIX_RE.sub("", stripped).strip(" ,")
    if len(no_house) >= 3 and no_house.lower() != lower_stripped:
        _add(
            f"{no_house}, {clean_city}"
            if clean_city and clean_city.lower() not in no_house.lower()
            else no_house
        )

    return candidates[:2]


def search_pakistan_locations(
    query: str,
    limit: int = 6,
    *,
    city: Optional[str] = None,
    province: Optional[str] = None,
    lat: Optional[float] = None,
    lng: Optional[float] = None,
) -> dict[str, Any]:
    """Forward-geocode Pakistan cities, areas, streets, and landmarks via cached Nominatim proxy."""
    clean_query = " ".join(query.strip().split())
    if not clean_query or len(clean_query) < 2:
        return {
            "available": True,
            "query": clean_query,
            "items": [],
            "cached": False,
            "message": "Enter at least 2 characters to search locations.",
        }

    if not settings.GEOCODING_ENABLED:
        return {
            "available": False,
            "query": clean_query,
            "items": [],
            "cached": False,
            "message": "Address search service is disabled; pin your location manually on the map.",
        }

    clean_city = " ".join(city.strip().split()) if isinstance(city, str) and city.strip() else ""
    clean_province = (
        " ".join(province.strip().split())
        if isinstance(province, str) and province.strip()
        else ""
    )
    bias_lat = round(float(lat), 2) if lat is not None and math.isfinite(float(lat)) else None
    bias_lng = round(float(lng), 2) if lng is not None and math.isfinite(float(lng)) else None

    cache_key = (clean_query.lower(), clean_city.lower(), clean_province.lower(), limit)
    now = time.monotonic()
    ttl = max(1, int(settings.GEOCODING_CACHE_TTL_SECONDS))
    with _CACHE_LOCK:
        entry = _SEARCH_CACHE.get(cache_key)
        if entry is not None and (now - entry[0]) < ttl:
            cached_payload = dict(entry[1])
            cached_payload["cached"] = True
            return cached_payload

    candidates = _build_search_candidates(clean_query, city=clean_city, province=clean_province)
    raw_items: Any = []
    try:
        for cand in candidates:
            params: dict[str, Any] = {
                "q": cand,
                "format": "jsonv2",
                "addressdetails": 1,
                "countrycodes": settings.GEOCODING_COUNTRY_CODE,
                "limit": limit,
            }
            if bias_lat is not None and bias_lng is not None:
                params["viewbox"] = (
                    f"{bias_lng - 0.35:.4f},{bias_lat + 0.35:.4f},"
                    f"{bias_lng + 0.35:.4f},{bias_lat - 0.35:.4f}"
                )
                params["bounded"] = 0

            resp_data = _nominatim_get("/search", params)
            if isinstance(resp_data, list) and len(resp_data) > 0:
                raw_items = resp_data
                break
    except Exception as exc:
        logger.warning("Geocoding forward search failed (%s): %s", type(exc).__name__, exc)
        return {
            "available": False,
            "query": clean_query,
            "items": [],
            "cached": False,
            "message": "Location search is temporarily unavailable. Retry or click on the map to pin the spot manually.",
        }

    suggestions: list[dict[str, Any]] = []
    if isinstance(raw_items, list):
        for raw in raw_items:
            if not isinstance(raw, dict):
                continue
            try:
                item_lat = float(raw["lat"])
                item_lon = float(raw["lon"])
            except (KeyError, TypeError, ValueError):
                continue
            if not (math.isfinite(item_lat) and math.isfinite(item_lon)):
                continue
            display_name = str(raw.get("display_name") or "").strip()
            if not display_name:
                continue
            short_label, item_city, item_district, item_province = _extract_address_metadata(
                raw.get("address"),
                display_name,
            )
            suggestions.append(
                {
                    "display_name": display_name,
                    "short_label": short_label,
                    "latitude": round(item_lat, 6),
                    "longitude": round(item_lon, 6),
                    "city": item_city,
                    "district": item_district,
                    "province": item_province,
                    "category": str(raw.get("category") or "") or None,
                    "osm_type": str(raw.get("osm_type") or "") or None,
                }
            )

    payload: dict[str, Any] = {
        "available": True,
        "query": clean_query,
        "items": suggestions,
        "cached": False,
        "message": (
            None
            if suggestions
            else "No matching places found in Pakistan for this phrase. Try a nearby landmark or pin manually on the map."
        ),
    }
    with _CACHE_LOCK:
        _prune_cache(_SEARCH_CACHE)
        _SEARCH_CACHE[cache_key] = (time.monotonic(), dict(payload))
    return payload


def reverse_geocode_location(latitude: float, longitude: float) -> dict[str, Any]:
    """Reverse-geocode map coordinates into an editable Pakistan street/area suggestion."""
    rounded_lat = round(float(latitude), 5)
    rounded_lon = round(float(longitude), 5)

    if not settings.GEOCODING_ENABLED:
        return {
            "available": False,
            "latitude": float(latitude),
            "longitude": float(longitude),
            "display_name": None,
            "suggested_address": None,
            "city": None,
            "district": None,
            "province": None,
            "cached": False,
            "message": "Address suggestion is disabled; enter your street or landmark manually.",
        }

    cache_key = (rounded_lat, rounded_lon)
    now = time.monotonic()
    ttl = max(1, int(settings.GEOCODING_CACHE_TTL_SECONDS))
    with _CACHE_LOCK:
        entry = _REVERSE_CACHE.get(cache_key)
        if entry is not None and (now - entry[0]) < ttl:
            cached_payload = dict(entry[1])
            cached_payload["latitude"] = float(latitude)
            cached_payload["longitude"] = float(longitude)
            cached_payload["cached"] = True
            return cached_payload

    try:
        raw = _nominatim_get(
            "/reverse",
            {
                "lat": f"{latitude:.6f}",
                "lon": f"{longitude:.6f}",
                "format": "jsonv2",
                "addressdetails": 1,
                "zoom": 18,
            },
        )
    except Exception as exc:
        logger.warning("Geocoding reverse lookup failed (%s): %s", type(exc).__name__, exc)
        return {
            "available": False,
            "latitude": float(latitude),
            "longitude": float(longitude),
            "display_name": None,
            "suggested_address": None,
            "city": None,
            "district": None,
            "province": None,
            "cached": False,
            "message": "Could not look up street address automatically; enter your street or landmark manually.",
        }

    if not isinstance(raw, dict) or raw.get("error") or not raw.get("display_name"):
        return {
            "available": False,
            "latitude": float(latitude),
            "longitude": float(longitude),
            "display_name": None,
            "suggested_address": None,
            "city": None,
            "district": None,
            "province": None,
            "cached": False,
            "message": "No street record found at this exact coordinate; enter the landmark manually.",
        }

    display_name = str(raw["display_name"]).strip()
    short_label, city, district, province = _extract_address_metadata(
        raw.get("address"),
        display_name,
    )

    payload: dict[str, Any] = {
        "available": True,
        "latitude": float(latitude),
        "longitude": float(longitude),
        "display_name": display_name,
        "suggested_address": short_label,
        "city": city,
        "district": district,
        "province": province,
        "cached": False,
        "message": None,
    }
    with _CACHE_LOCK:
        _prune_cache(_REVERSE_CACHE)
        _REVERSE_CACHE[cache_key] = (time.monotonic(), dict(payload))
    return payload
