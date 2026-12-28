"""Geographic DBSCAN hotspot detection service for privacy-safe administrative analytics."""

import hashlib
import logging
import math
import threading
import time
from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import date, datetime, timezone
from typing import Optional

from fastapi import status
from sqlalchemy import and_, func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.exceptions import AppException
from app.models.category import Category
from app.models.complaint import Complaint
from app.models.enums import ComplaintStatus
from app.schemas.analytics import (
    HotspotAnalysisResponse,
    HotspotCategoryCount,
    HotspotClusterItem,
    HotspotComplaintItem,
)
from app.services.analytics_service import _apply_dt_bounds, _normalize_date_range, _pct
from app.services.sla_service import TERMINAL_COMPLAINT_STATUSES

logger = logging.getLogger(__name__)

EARTH_RADIUS_KM = 6371.0088
_MAX_CACHE_ENTRIES = 64

_CACHE_LOCK = threading.Lock()
_HOTSPOT_CACHE: dict[tuple, tuple[float, HotspotAnalysisResponse]] = {}

_ELIGIBLE_STATUS_VALUES: list[str] = [
    s.value for s in ComplaintStatus if s not in TERMINAL_COMPLAINT_STATUSES
]
_EXCLUDED_STATUS_VALUES: list[str] = sorted(
    s.value for s in TERMINAL_COMPLAINT_STATUSES
)


@dataclass(frozen=True)
class _GeoComplaintRecord:
    """Minimal privacy-safe complaint record needed for spatial hotspot clustering."""

    complaint_id: int
    tracking_id: str
    latitude: float
    longitude: float
    category_id: int
    category_name: str
    status: ComplaintStatus
    short_description: str
    created_at: datetime


def _truncate_description(text: Optional[str], max_length: int = 140) -> str:
    """Return a whitespace-normalized short description suitable for hotspot summaries."""
    normalized = " ".join((text or "").split())
    if len(normalized) <= max_length:
        return normalized
    return f"{normalized[: max_length - 3].rstrip()}..."


def _to_complaint_item(rec: _GeoComplaintRecord) -> HotspotComplaintItem:
    """Convert an internal spatial record to the privacy-safe API summary schema."""
    return HotspotComplaintItem(
        complaint_id=rec.complaint_id,
        tracking_id=rec.tracking_id,
        category_id=rec.category_id,
        category_name=rec.category_name,
        status=rec.status,
        latitude=rec.latitude,
        longitude=rec.longitude,
        short_description=rec.short_description,
        created_at=rec.created_at,
    )


def clear_hotspot_cache() -> None:
    """Clear the in-process hotspot analysis cache (primarily for tests)."""
    with _CACHE_LOCK:
        _HOTSPOT_CACHE.clear()


def is_valid_coordinate(latitude: Optional[float], longitude: Optional[float]) -> bool:
    """Validate finite GPS coordinates and exclude missing or (0, 0) placeholder values."""
    if latitude is None or longitude is None:
        return False
    if isinstance(latitude, bool) or isinstance(longitude, bool):
        return False
    try:
        lat = float(latitude)
        lon = float(longitude)
    except (TypeError, ValueError):
        return False
    if not (math.isfinite(lat) and math.isfinite(lon)):
        return False
    if lat < -90.0 or lat > 90.0 or lon < -180.0 or lon > 180.0:
        return False
    if lat == 0.0 and lon == 0.0:
        return False
    return True


def haversine_distance_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate great-circle distance in kilometres between two WGS84 points."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)
    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * (math.sin(d_lambda / 2.0) ** 2)
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))
    return EARTH_RADIUS_KM * c


def _compute_spherical_centroid(points: list[_GeoComplaintRecord]) -> tuple[float, float]:
    """Compute spherical geographic centroid in degrees without inventing a fallback location."""
    if not points:
        raise ValueError("Cannot calculate geographic center for an empty cluster.")

    x = 0.0
    y = 0.0
    z = 0.0
    for pt in points:
        lat_r = math.radians(pt.latitude)
        lon_r = math.radians(pt.longitude)
        cos_lat = math.cos(lat_r)
        x += cos_lat * math.cos(lon_r)
        y += cos_lat * math.sin(lon_r)
        z += math.sin(lat_r)

    n = float(len(points))
    x /= n
    y /= n
    z /= n
    norm = math.sqrt(x * x + y * y + z * z)
    if norm < 1e-12:
        center_lat = sum(pt.latitude for pt in points) / n
        center_lon = sum(pt.longitude for pt in points) / n
        return round(center_lat, 6), round(center_lon, 6)

    hyp = math.hypot(x, y)
    center_lat = math.degrees(math.atan2(z, hyp))
    center_lon = math.degrees(math.atan2(y, x))
    return round(center_lat, 6), round(center_lon, 6)


def _stable_hotspot_id(eps_km: float, min_samples: int, complaint_ids: list[int]) -> str:
    """Build a deterministic identifier for a cluster's parameter set and complaint IDs."""
    payload = f"{eps_km:.4f}:{min_samples}:{','.join(str(cid) for cid in complaint_ids)}"
    digest = hashlib.sha256(payload.encode("utf-8")).hexdigest()[:10].upper()
    return f"HS-{digest}"


def _run_dbscan_clustering(
    records: list[_GeoComplaintRecord],
    eps_km: float,
    min_samples: int,
) -> list[int]:
    """Execute haversine DBSCAN clustering over radian-converted coordinates."""
    try:
        import numpy as np
        from sklearn.cluster import DBSCAN
    except ImportError as exc:
        logger.error("scikit-learn/numpy unavailable for DBSCAN hotspot detection: %s", exc)
        raise AppException(
            "Geographic hotspot clustering runtime is unavailable.",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            error_code="SERVICE_UNAVAILABLE",
        ) from exc

    coords_deg = np.array(
        [[rec.latitude, rec.longitude] for rec in records],
        dtype=np.float64,
    )
    coords_rad = np.radians(coords_deg)
    eps_radians = eps_km / EARTH_RADIUS_KM

    model = DBSCAN(eps=eps_radians, min_samples=min_samples, metric="haversine")
    labels = model.fit_predict(coords_rad)
    return [int(lbl) for lbl in labels]


def detect_complaint_hotspots(
    db: Session,
    *,
    eps_km: Optional[float] = None,
    min_samples: Optional[int] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    category_id: Optional[int] = None,
    status_filter: Optional[ComplaintStatus] = None,
) -> HotspotAnalysisResponse:
    """Detect spatial complaint hotspots via haversine DBSCAN without exposing citizen PII."""
    resolved_eps_km = (
        float(eps_km) if eps_km is not None else settings.HOTSPOT_DBSCAN_EPS_KM
    )
    resolved_min_samples = (
        int(min_samples) if min_samples is not None else settings.HOTSPOT_DBSCAN_MIN_SAMPLES
    )

    if not math.isfinite(resolved_eps_km) or resolved_eps_km <= 0.0 or resolved_eps_km > 100.0:
        raise AppException(
            "eps_km must be a finite number in (0.0, 100.0].",
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            error_code="VALIDATION_ERROR",
        )
    if resolved_min_samples < 2 or resolved_min_samples > 1000:
        raise AppException(
            "min_samples must be between 2 and 1000.",
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            error_code="VALIDATION_ERROR",
        )

    start_dt, end_dt = _normalize_date_range(start_date, end_date)
    scope_filters = list(_apply_dt_bounds(Complaint.created_at, start_dt, end_dt))
    if category_id is not None:
        scope_filters.append(Complaint.category_id == category_id)

    # Active DBSCAN hotspots must only include unresolved civic complaints.
    # Terminal records (resolved, closed, rejected_by_officer) stay preserved in DB
    # but are excluded before spatial clustering.
    terminal_count_filters = [
        *scope_filters,
        Complaint.status.in_(TERMINAL_COMPLAINT_STATUSES),
    ]
    if status_filter is not None and status_filter in TERMINAL_COMPLAINT_STATUSES:
        terminal_count_filters.append(Complaint.status == status_filter)
    excluded_resolved_count = int(
        db.scalar(select(func.count(Complaint.id)).where(*terminal_count_filters)) or 0
    )

    base_filters = [
        *scope_filters,
        Complaint.status.notin_(TERMINAL_COMPLAINT_STATUSES),
    ]
    if status_filter is not None:
        base_filters.append(Complaint.status == status_filter)

    sql_geo_filters = [
        *base_filters,
        Complaint.latitude.is_not(None),
        Complaint.longitude.is_not(None),
        Complaint.latitude >= -90.0,
        Complaint.latitude <= 90.0,
        Complaint.longitude >= -180.0,
        Complaint.longitude <= 180.0,
        ~and_(Complaint.latitude == 0.0, Complaint.longitude == 0.0),
    ]

    total_matching = int(
        db.scalar(select(func.count(Complaint.id)).where(*base_filters)) or 0
    )

    watermark_row = db.execute(
        select(
            func.count(Complaint.id),
            func.max(Complaint.id),
            func.max(Complaint.updated_at),
        ).where(*sql_geo_filters)
    ).one()
    sql_valid_count = int(watermark_row[0] or 0)
    max_id = int(watermark_row[1] or 0)
    max_updated_at = watermark_row[2].isoformat() if watermark_row[2] is not None else None

    max_points = settings.HOTSPOT_MAX_POINTS
    cache_ttl = settings.HOTSPOT_CACHE_TTL_SECONDS
    cache_key = (
        "v2_unresolved",
        round(resolved_eps_km, 6),
        resolved_min_samples,
        start_date.isoformat() if start_date else None,
        end_date.isoformat() if end_date else None,
        category_id,
        status_filter.value if status_filter else None,
        max_points,
        total_matching,
        excluded_resolved_count,
        sql_valid_count,
        max_id,
        max_updated_at,
    )

    if cache_ttl > 0:
        now_mono = time.monotonic()
        with _CACHE_LOCK:
            cached_entry = _HOTSPOT_CACHE.get(cache_key)
            if cached_entry is not None and (now_mono - cached_entry[0]) <= cache_ttl:
                return cached_entry[1].model_copy(update={"cached": True})

    rows = db.execute(
        select(
            Complaint.id,
            Complaint.tracking_id,
            Complaint.latitude,
            Complaint.longitude,
            Complaint.category_id,
            Category.name.label("category_name"),
            Complaint.status,
            Complaint.description,
            Complaint.created_at,
        )
        .join(Category, Category.id == Complaint.category_id)
        .where(*sql_geo_filters)
        .order_by(Complaint.created_at.desc(), Complaint.id.desc())
        .limit(max_points)
    ).all()

    valid_records: list[_GeoComplaintRecord] = []
    python_excluded = 0
    for row in rows:
        if not is_valid_coordinate(row.latitude, row.longitude):
            python_excluded += 1
            continue
        valid_records.append(
            _GeoComplaintRecord(
                complaint_id=int(row.id),
                tracking_id=str(row.tracking_id),
                latitude=float(row.latitude),
                longitude=float(row.longitude),
                category_id=int(row.category_id),
                category_name=str(row.category_name),
                status=row.status,
                short_description=_truncate_description(row.description),
                created_at=row.created_at,
            )
        )

    truncated = sql_valid_count > max_points
    total_valid_complaints = len(valid_records)
    excluded_invalid_count = max(0, (total_matching - sql_valid_count) + python_excluded)

    analyzed_at = datetime.now(timezone.utc)

    if total_valid_complaints < resolved_min_samples:
        sorted_noise_records = sorted(valid_records, key=lambda rec: rec.complaint_id)
        response = HotspotAnalysisResponse(
            eps_km=resolved_eps_km,
            min_samples=resolved_min_samples,
            start_date=start_date,
            end_date=end_date,
            category_id=category_id,
            status_filter=status_filter,
            total_matching_complaints=total_matching,
            total_valid_complaints=total_valid_complaints,
            excluded_invalid_count=excluded_invalid_count,
            excluded_resolved_count=excluded_resolved_count,
            eligible_statuses=_ELIGIBLE_STATUS_VALUES,
            excluded_statuses=_EXCLUDED_STATUS_VALUES,
            truncated=truncated,
            cluster_count=0,
            clustered_complaint_count=0,
            noise_count=total_valid_complaints,
            noise_complaint_ids=[rec.complaint_id for rec in sorted_noise_records],
            noise_complaints=[_to_complaint_item(rec) for rec in sorted_noise_records],
            cached=False,
            analyzed_at=analyzed_at,
            hotspots=[],
        )
    else:
        labels = _run_dbscan_clustering(
            valid_records,
            eps_km=resolved_eps_km,
            min_samples=resolved_min_samples,
        )

        grouped: dict[int, list[_GeoComplaintRecord]] = defaultdict(list)
        noise_records: list[_GeoComplaintRecord] = []
        for rec, label in zip(valid_records, labels):
            if label == -1:
                noise_records.append(rec)
            else:
                grouped[label].append(rec)

        ordered_groups = sorted(
            grouped.values(),
            key=lambda members: (
                -len(members),
                min(m.created_at for m in members),
                min(m.complaint_id for m in members),
            ),
        )

        hotspots: list[HotspotClusterItem] = []
        clustered_count = 0
        for sequential_id, members in enumerate(ordered_groups):
            sorted_members = sorted(members, key=lambda m: m.complaint_id)
            member_ids = [m.complaint_id for m in sorted_members]
            clustered_count += len(member_ids)
            center_lat, center_lon = _compute_spherical_centroid(sorted_members)
            radius_km = round(
                max(
                    haversine_distance_km(center_lat, center_lon, m.latitude, m.longitude)
                    for m in sorted_members
                ),
                4,
            )

            cat_counts = Counter((m.category_id, m.category_name) for m in sorted_members)
            category_dist = [
                HotspotCategoryCount(
                    category_id=cat_id,
                    category_name=cat_name,
                    count=count,
                    percentage=_pct(count, len(member_ids)),
                )
                for (cat_id, cat_name), count in sorted(
                    cat_counts.items(),
                    key=lambda item: (-item[1], item[0][1]),
                )
            ]

            hotspots.append(
                HotspotClusterItem(
                    hotspot_id=_stable_hotspot_id(
                        resolved_eps_km, resolved_min_samples, member_ids
                    ),
                    cluster_id=sequential_id,
                    complaint_count=len(member_ids),
                    center_latitude=center_lat,
                    center_longitude=center_lon,
                    radius_km=radius_km,
                    category_distribution=category_dist,
                    complaint_ids=member_ids,
                    complaints=[_to_complaint_item(m) for m in sorted_members],
                    earliest_complaint_at=min(m.created_at for m in sorted_members),
                    latest_complaint_at=max(m.created_at for m in sorted_members),
                )
            )

        sorted_noise_records = sorted(noise_records, key=lambda rec: rec.complaint_id)
        response = HotspotAnalysisResponse(
            eps_km=resolved_eps_km,
            min_samples=resolved_min_samples,
            start_date=start_date,
            end_date=end_date,
            category_id=category_id,
            status_filter=status_filter,
            total_matching_complaints=total_matching,
            total_valid_complaints=total_valid_complaints,
            excluded_invalid_count=excluded_invalid_count,
            excluded_resolved_count=excluded_resolved_count,
            eligible_statuses=_ELIGIBLE_STATUS_VALUES,
            excluded_statuses=_EXCLUDED_STATUS_VALUES,
            truncated=truncated,
            cluster_count=len(hotspots),
            clustered_complaint_count=clustered_count,
            noise_count=len(sorted_noise_records),
            noise_complaint_ids=[rec.complaint_id for rec in sorted_noise_records],
            noise_complaints=[_to_complaint_item(rec) for rec in sorted_noise_records],
            cached=False,
            analyzed_at=analyzed_at,
            hotspots=hotspots,
        )

    if cache_ttl > 0:
        now_mono = time.monotonic()
        with _CACHE_LOCK:
            if len(_HOTSPOT_CACHE) >= _MAX_CACHE_ENTRIES:
                oldest_key = min(_HOTSPOT_CACHE, key=lambda k: _HOTSPOT_CACHE[k][0])
                _HOTSPOT_CACHE.pop(oldest_key, None)
            _HOTSPOT_CACHE[cache_key] = (now_mono, response)

    return response
