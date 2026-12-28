"""Read-only database-aggregated analytics service for the Admin dashboard."""

import importlib.util
from datetime import date, datetime, time, timedelta, timezone
from pathlib import Path
from typing import Optional

from fastapi import status
from sqlalchemy import Numeric, and_, case, cast, distinct, func, or_, select
from sqlalchemy.orm import Session, aliased

from app.core.config import settings
from app.core.exceptions import AppException
from app.models.ai_analysis import AIAnalysis
from app.models.assignment import ComplaintAssignment
from app.models.category import Category
from app.models.complaint import Complaint
from app.models.complaint_history import ComplaintHistory
from app.models.department import Department
from app.models.duplicate_match import DuplicateMatch
from app.models.enums import (
    AIAnalysisStatus,
    AITaskType,
    ComplaintActionType,
    ComplaintStatus,
    DuplicateReviewStatus,
    PriorityLevel,
    UserRole,
)
from app.models.feedback import Feedback
from app.models.resolution import Resolution
from app.models.user import User
from app.schemas.analytics import (
    AIAnalyticsOverviewResponse,
    AIModelOperationalStatus,
    CategoryAnalyticsItem,
    CategoryAnalyticsResponse,
    CategoryStatusBreakdown,
    ComplaintTrendPoint,
    ComplaintTrendResponse,
    DashboardOverviewResponse,
    DepartmentAnalyticsItem,
    DepartmentAnalyticsResponse,
    DuplicateAnalyticsResponse,
    EscalationAnalyticsResponse,
    EscalationDepartmentItem,
    EscalationPriorityItem,
    FeedbackAnalyticsResponse,
    FeedbackDepartmentItem,
    FeedbackOfficerItem,
    FeedbackRatingBucket,
    FeedbackTrendItem,
    GeographicClusterBucket,
    GeographicComplaintPoint,
    GeographicComplaintResponse,
    OfficerAnalyticsItem,
    OfficerAnalyticsResponse,
    PriorityAnalyticsResponse,
    PriorityCountItem,
    ResolutionAnalyticsResponse,
    ResolutionDepartmentItem,
    ResolutionOfficerItem,
    ResolutionTrendItem,
    SLAAnalyticsResponse,
    StatusAnalyticsResponse,
    StatusCountItem,
)
from app.services.sla_service import TERMINAL_COMPLAINT_STATUSES

_RESOLVED_OR_CLOSED = {ComplaintStatus.RESOLVED, ComplaintStatus.CLOSED}
_VALID_TREND_INTERVALS = {"day", "week", "month"}


def _normalize_date_range(
    start_date: Optional[date],
    end_date: Optional[date],
) -> tuple[Optional[datetime], Optional[datetime]]:
    """Validate start_date <= end_date and convert to inclusive UTC datetime bounds."""
    if start_date is not None and end_date is not None and start_date > end_date:
        raise AppException(
            "start_date cannot be later than end_date.",
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            error_code="VALIDATION_ERROR",
        )
    start_dt = (
        datetime.combine(start_date, time.min, tzinfo=timezone.utc)
        if start_date is not None
        else None
    )
    end_dt = (
        datetime.combine(end_date, time.max, tzinfo=timezone.utc)
        if end_date is not None
        else None
    )
    return start_dt, end_dt


def _apply_dt_bounds(column, start_dt: Optional[datetime], end_dt: Optional[datetime]):
    """Build SQL filter conditions for an optional UTC datetime range."""
    conditions = []
    if start_dt is not None:
        conditions.append(column >= start_dt)
    if end_dt is not None:
        conditions.append(column <= end_dt)
    return conditions


def _pct(part: int, whole: int) -> float:
    """Compute a percentage rounded to 2 decimal places without division by zero."""
    if whole <= 0:
        return 0.0
    return round((part / whole) * 100.0, 2)


def get_dashboard_overview(
    db: Session,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
) -> DashboardOverviewResponse:
    """Return genuine database-derived KPI counts (complaint dates filtered by created_at)."""
    start_dt, end_dt = _normalize_date_range(start_date, end_date)
    now_utc = datetime.now(timezone.utc)
    comp_filters = _apply_dt_bounds(Complaint.created_at, start_dt, end_dt)

    status_rows = db.execute(
        select(Complaint.status, func.count(Complaint.id))
        .where(*comp_filters)
        .group_by(Complaint.status)
    ).all()
    counts_by_status: dict[ComplaintStatus, int] = {
        row[0]: int(row[1]) for row in status_rows
    }

    total_complaints = sum(counts_by_status.values())
    new_complaints = counts_by_status.get(ComplaintStatus.SUBMITTED, 0)
    under_review = counts_by_status.get(ComplaintStatus.UNDER_REVIEW, 0)
    assigned = counts_by_status.get(ComplaintStatus.ASSIGNED, 0)
    in_progress = counts_by_status.get(ComplaintStatus.IN_PROGRESS, 0)
    reopened = counts_by_status.get(ComplaintStatus.REOPENED, 0)
    resolved = counts_by_status.get(ComplaintStatus.RESOLVED, 0)
    closed = counts_by_status.get(ComplaintStatus.CLOSED, 0)
    rejected = counts_by_status.get(ComplaintStatus.REJECTED_BY_OFFICER, 0)
    pending = new_complaints + under_review + assigned + in_progress + reopened

    overdue_count = int(
        db.scalar(
            select(func.count(Complaint.id)).where(
                *comp_filters,
                Complaint.due_at.is_not(None),
                Complaint.due_at <= now_utc,
                Complaint.status.notin_(TERMINAL_COMPLAINT_STATUSES),
            )
        )
        or 0
    )

    escalated_count = int(
        db.scalar(
            select(func.count(Complaint.id)).where(
                *comp_filters,
                Complaint.is_escalated.is_(True),
            )
        )
        or 0
    )

    role_rows = db.execute(
        select(User.role, func.count(User.id))
        .where(User.is_active.is_(True))
        .group_by(User.role)
    ).all()
    active_users: dict[UserRole, int] = {row[0]: int(row[1]) for row in role_rows}

    res_filters = _apply_dt_bounds(Resolution.resolved_at, start_dt, end_dt)
    total_resolutions = int(
        db.scalar(select(func.count(Resolution.id)).where(*res_filters)) or 0
    )

    fb_filters = _apply_dt_bounds(Feedback.created_at, start_dt, end_dt)
    avg_rating_raw = db.scalar(select(func.avg(Feedback.rating)).where(*fb_filters))
    avg_rating = round(float(avg_rating_raw), 2) if avg_rating_raw is not None else None

    return DashboardOverviewResponse(
        total_complaints=total_complaints,
        new_complaints=new_complaints,
        pending_complaints=pending,
        under_review_complaints=under_review,
        assigned_complaints=assigned,
        in_progress_complaints=in_progress,
        reopened_complaints=reopened,
        resolved_complaints=resolved,
        closed_complaints=closed,
        rejected_complaints=rejected,
        overdue_complaints=overdue_count,
        escalated_complaints=escalated_count,
        total_active_citizens=active_users.get(UserRole.CITIZEN, 0),
        total_active_officers=active_users.get(UserRole.OFFICER, 0),
        total_active_admins=active_users.get(UserRole.ADMIN, 0),
        total_resolutions=total_resolutions,
        average_feedback_rating=avg_rating,
    )


def get_status_analytics(
    db: Session,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
) -> StatusAnalyticsResponse:
    """Return complaint counts and percentages across every ComplaintStatus enum value."""
    start_dt, end_dt = _normalize_date_range(start_date, end_date)
    comp_filters = _apply_dt_bounds(Complaint.created_at, start_dt, end_dt)

    rows = db.execute(
        select(Complaint.status, func.count(Complaint.id))
        .where(*comp_filters)
        .group_by(Complaint.status)
    ).all()
    counts = {row[0]: int(row[1]) for row in rows}
    total = sum(counts.values())

    items = [
        StatusCountItem(
            status=st,
            count=counts.get(st, 0),
            percentage=_pct(counts.get(st, 0), total),
        )
        for st in ComplaintStatus
    ]
    return StatusAnalyticsResponse(total_complaints=total, items=items)


def get_department_analytics(
    db: Session,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
) -> DepartmentAnalyticsResponse:
    """Aggregate complaints by department using a single LEFT JOIN query (includes 0-complaint depts)."""
    start_dt, end_dt = _normalize_date_range(start_date, end_date)
    now_utc = datetime.now(timezone.utc)
    join_conds = [Complaint.department_id == Department.id]
    join_conds.extend(_apply_dt_bounds(Complaint.created_at, start_dt, end_dt))

    pending_statuses = {
        ComplaintStatus.SUBMITTED,
        ComplaintStatus.UNDER_REVIEW,
        ComplaintStatus.ASSIGNED,
        ComplaintStatus.REOPENED,
    }

    stmt = (
        select(
            Department.id,
            Department.name,
            Department.code,
            Department.is_active,
            func.count(Complaint.id).label("total"),
            func.count(
                case((Complaint.status.in_(pending_statuses), Complaint.id))
            ).label("pending"),
            func.count(
                case((Complaint.status == ComplaintStatus.IN_PROGRESS, Complaint.id))
            ).label("in_progress"),
            func.count(
                case((Complaint.status.in_(_RESOLVED_OR_CLOSED), Complaint.id))
            ).label("resolved"),
            func.count(
                case(
                    (
                        and_(
                            Complaint.due_at.is_not(None),
                            Complaint.due_at <= now_utc,
                            Complaint.status.notin_(TERMINAL_COMPLAINT_STATUSES),
                        ),
                        Complaint.id,
                    )
                )
            ).label("overdue"),
            func.count(
                case((Complaint.is_escalated.is_(True), Complaint.id))
            ).label("escalated"),
        )
        .outerjoin(Complaint, and_(*join_conds))
        .group_by(Department.id, Department.name, Department.code, Department.is_active)
        .order_by(Department.id.asc())
    )

    items = []
    for row in db.execute(stmt).all():
        total = int(row.total)
        resolved = int(row.resolved)
        items.append(
            DepartmentAnalyticsItem(
                department_id=row.id,
                department_name=row.name,
                department_code=row.code,
                is_active=row.is_active,
                total_complaints=total,
                pending_complaints=int(row.pending),
                in_progress_complaints=int(row.in_progress),
                resolved_complaints=resolved,
                overdue_complaints=int(row.overdue),
                escalated_complaints=int(row.escalated),
                resolution_rate=_pct(resolved, total) if total > 0 else None,
            )
        )
    return DepartmentAnalyticsResponse(items=items)


def get_category_analytics(
    db: Session,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
) -> CategoryAnalyticsResponse:
    """Aggregate complaints and status distributions by category in a single SQL query."""
    start_dt, end_dt = _normalize_date_range(start_date, end_date)
    now_utc = datetime.now(timezone.utc)
    join_conds = [Complaint.category_id == Category.id]
    join_conds.extend(_apply_dt_bounds(Complaint.created_at, start_dt, end_dt))

    stmt = (
        select(
            Category.id,
            Category.name,
            Category.is_active,
            func.count(Complaint.id).label("total"),
            func.count(case((Complaint.status == ComplaintStatus.SUBMITTED, Complaint.id))).label("submitted"),
            func.count(case((Complaint.status == ComplaintStatus.UNDER_REVIEW, Complaint.id))).label("under_review"),
            func.count(case((Complaint.status == ComplaintStatus.ASSIGNED, Complaint.id))).label("assigned"),
            func.count(case((Complaint.status == ComplaintStatus.IN_PROGRESS, Complaint.id))).label("in_progress"),
            func.count(case((Complaint.status == ComplaintStatus.REOPENED, Complaint.id))).label("reopened"),
            func.count(case((Complaint.status == ComplaintStatus.RESOLVED, Complaint.id))).label("resolved"),
            func.count(case((Complaint.status == ComplaintStatus.CLOSED, Complaint.id))).label("closed"),
            func.count(case((Complaint.status == ComplaintStatus.REJECTED_BY_OFFICER, Complaint.id))).label("rejected"),
            func.count(
                case(
                    (
                        and_(
                            Complaint.due_at.is_not(None),
                            Complaint.due_at <= now_utc,
                            Complaint.status.notin_(TERMINAL_COMPLAINT_STATUSES),
                        ),
                        Complaint.id,
                    )
                )
            ).label("overdue"),
            func.count(case((Complaint.is_escalated.is_(True), Complaint.id))).label("escalated"),
        )
        .outerjoin(Complaint, and_(*join_conds))
        .group_by(Category.id, Category.name, Category.is_active)
        .order_by(Category.id.asc())
    )

    items = []
    for row in db.execute(stmt).all():
        total = int(row.total)
        resolved_total = int(row.resolved) + int(row.closed)
        items.append(
            CategoryAnalyticsItem(
                category_id=row.id,
                category_name=row.name,
                is_active=row.is_active,
                total_complaints=total,
                status_distribution=CategoryStatusBreakdown(
                    submitted=int(row.submitted),
                    under_review=int(row.under_review),
                    assigned=int(row.assigned),
                    in_progress=int(row.in_progress),
                    reopened=int(row.reopened),
                    resolved=int(row.resolved),
                    closed=int(row.closed),
                    rejected_by_officer=int(row.rejected),
                ),
                overdue_complaints=int(row.overdue),
                escalated_complaints=int(row.escalated),
                resolution_rate=_pct(resolved_total, total) if total > 0 else None,
            )
        )
    return CategoryAnalyticsResponse(items=items)


def get_priority_analytics(
    db: Session,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
) -> PriorityAnalyticsResponse:
    """Return final priority distribution alongside genuine non-null AI priority counts."""
    start_dt, end_dt = _normalize_date_range(start_date, end_date)
    comp_filters = _apply_dt_bounds(Complaint.created_at, start_dt, end_dt)

    total_complaints = int(
        db.scalar(select(func.count(Complaint.id)).where(*comp_filters)) or 0
    )

    final_rows = db.execute(
        select(Complaint.final_priority, func.count(Complaint.id))
        .where(*comp_filters, Complaint.final_priority.is_not(None))
        .group_by(Complaint.final_priority)
    ).all()
    final_counts = {row[0]: int(row[1]) for row in final_rows}

    ai_rows = db.execute(
        select(Complaint.ai_suggested_priority, func.count(Complaint.id))
        .where(*comp_filters, Complaint.ai_suggested_priority.is_not(None))
        .group_by(Complaint.ai_suggested_priority)
    ).all()
    ai_counts = {row[0]: int(row[1]) for row in ai_rows}
    ai_total = sum(ai_counts.values())

    overridden_count = int(
        db.scalar(
            select(func.count(Complaint.id)).where(
                *comp_filters,
                Complaint.is_priority_overridden.is_(True),
            )
        )
        or 0
    )

    return PriorityAnalyticsResponse(
        total_complaints=total_complaints,
        final_priority_distribution=[
            PriorityCountItem(
                priority=prio,
                count=final_counts.get(prio, 0),
                percentage=_pct(final_counts.get(prio, 0), total_complaints),
            )
            for prio in PriorityLevel
        ],
        ai_suggested_total=ai_total,
        ai_suggested_distribution=[
            PriorityCountItem(
                priority=prio,
                count=ai_counts.get(prio, 0),
                percentage=_pct(ai_counts.get(prio, 0), ai_total),
            )
            for prio in PriorityLevel
        ],
        admin_overridden_count=overridden_count,
        override_percentage=_pct(overridden_count, total_complaints),
    )


def get_sla_analytics(
    db: Session,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
) -> SLAAnalyticsResponse:
    """Separate historical SLA compliance (latest resolution vs due_at) from active overdue workload."""
    start_dt, end_dt = _normalize_date_range(start_date, end_date)
    now_utc = datetime.now(timezone.utc)
    comp_filters = _apply_dt_bounds(Complaint.created_at, start_dt, end_dt)

    total_with_sla = int(
        db.scalar(
            select(func.count(Complaint.id)).where(
                *comp_filters,
                Complaint.due_at.is_not(None),
            )
        )
        or 0
    )

    currently_overdue = int(
        db.scalar(
            select(func.count(Complaint.id)).where(
                *comp_filters,
                Complaint.due_at.is_not(None),
                Complaint.due_at <= now_utc,
                Complaint.status.notin_(TERMINAL_COMPLAINT_STATUSES),
            )
        )
        or 0
    )

    escalated_count = int(
        db.scalar(
            select(func.count(Complaint.id)).where(
                *comp_filters,
                Complaint.is_escalated.is_(True),
            )
        )
        or 0
    )

    # Evaluate latest resolution timestamp per complaint so reopened complaints are counted once
    latest_res_subq = (
        select(
            Resolution.complaint_id.label("complaint_id"),
            func.max(Resolution.resolved_at).label("latest_resolved_at"),
        )
        .group_by(Resolution.complaint_id)
        .subquery()
    )

    sla_row = db.execute(
        select(
            func.count(
                case(
                    (
                        latest_res_subq.c.latest_resolved_at <= Complaint.due_at,
                        Complaint.id,
                    )
                )
            ).label("within_sla"),
            func.count(
                case(
                    (
                        latest_res_subq.c.latest_resolved_at > Complaint.due_at,
                        Complaint.id,
                    )
                )
            ).label("after_sla"),
        )
        .select_from(Complaint)
        .join(latest_res_subq, latest_res_subq.c.complaint_id == Complaint.id)
        .where(
            *comp_filters,
            Complaint.due_at.is_not(None),
            Complaint.status.in_(_RESOLVED_OR_CLOSED),
        )
    ).one()

    within_sla = int(sla_row.within_sla)
    after_sla = int(sla_row.after_sla)
    evaluated_resolved = within_sla + after_sla

    return SLAAnalyticsResponse(
        total_with_sla_deadline=total_with_sla,
        resolved_within_sla=within_sla,
        resolved_after_sla=after_sla,
        sla_compliance_percentage=(
            _pct(within_sla, evaluated_resolved) if evaluated_resolved > 0 else None
        ),
        currently_overdue_complaints=currently_overdue,
        escalated_complaints=escalated_count,
    )


def get_escalation_analytics(
    db: Session,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
) -> EscalationAnalyticsResponse:
    """Return read-only historical and active escalation breakdowns."""
    start_dt, end_dt = _normalize_date_range(start_date, end_date)
    now_utc = datetime.now(timezone.utc)
    comp_filters = _apply_dt_bounds(Complaint.created_at, start_dt, end_dt)

    summary = db.execute(
        select(
            func.count(Complaint.id).label("total"),
            func.count(case((Complaint.is_escalated.is_(True), Complaint.id))).label("escalated"),
            func.count(
                case(
                    (
                        and_(
                            Complaint.is_escalated.is_(True),
                            Complaint.status.notin_(TERMINAL_COMPLAINT_STATUSES),
                        ),
                        Complaint.id,
                    )
                )
            ).label("escalated_unresolved"),
            func.count(
                case(
                    (
                        and_(
                            Complaint.is_escalated.is_(True),
                            Complaint.status.in_(_RESOLVED_OR_CLOSED),
                        ),
                        Complaint.id,
                    )
                )
            ).label("escalated_resolved"),
            func.count(
                case(
                    (
                        and_(
                            Complaint.due_at.is_not(None),
                            Complaint.due_at <= now_utc,
                            Complaint.status.notin_(TERMINAL_COMPLAINT_STATUSES),
                        ),
                        Complaint.id,
                    )
                )
            ).label("currently_overdue"),
        ).where(*comp_filters)
    ).one()

    dept_rows = db.execute(
        select(
            Department.id,
            Department.name,
            func.count(Complaint.id),
        )
        .select_from(Complaint)
        .outerjoin(Department, Complaint.department_id == Department.id)
        .where(*comp_filters, Complaint.is_escalated.is_(True))
        .group_by(Department.id, Department.name)
        .order_by(func.count(Complaint.id).desc())
    ).all()

    prio_rows = db.execute(
        select(Complaint.final_priority, func.count(Complaint.id))
        .where(*comp_filters, Complaint.is_escalated.is_(True))
        .group_by(Complaint.final_priority)
        .order_by(func.count(Complaint.id).desc())
    ).all()

    total = int(summary.total)
    total_escalated = int(summary.escalated)

    return EscalationAnalyticsResponse(
        total_complaints=total,
        total_escalated_complaints=total_escalated,
        currently_overdue_complaints=int(summary.currently_overdue),
        escalated_unresolved_complaints=int(summary.escalated_unresolved),
        escalated_resolved_complaints=int(summary.escalated_resolved),
        escalation_percentage=_pct(total_escalated, total),
        by_department=[
            EscalationDepartmentItem(
                department_id=row[0],
                department_name=row[1] or "Unassigned",
                escalated_count=int(row[2]),
            )
            for row in dept_rows
        ],
        by_priority=[
            EscalationPriorityItem(priority=row[0], escalated_count=int(row[1]))
            for row in prio_rows
        ],
    )


def get_officer_analytics(
    db: Session,
    department_id: Optional[int] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    skip: int = 0,
    limit: int = 50,
) -> OfficerAnalyticsResponse:
    """Compute Officer workload, assignment, resolution, and duration metrics without N+1 queries."""
    start_dt, end_dt = _normalize_date_range(start_date, end_date)
    now_utc = datetime.now(timezone.utc)

    base_officers = select(User).where(User.role == UserRole.OFFICER)
    if department_id is not None:
        base_officers = base_officers.where(User.department_id == department_id)

    total_officers = int(
        db.scalar(select(func.count()).select_from(base_officers.subquery())) or 0
    )

    officer_rows = db.execute(
        select(
            User.id,
            User.full_name,
            User.department_id,
            Department.name.label("department_name"),
            User.is_active,
        )
        .outerjoin(Department, User.department_id == Department.id)
        .where(
            User.role == UserRole.OFFICER,
            *([User.department_id == department_id] if department_id is not None else []),
        )
        .order_by(User.id.asc())
        .offset(skip)
        .limit(limit)
    ).all()

    officer_ids = [row.id for row in officer_rows]
    if not officer_ids:
        return OfficerAnalyticsResponse(items=[], total=total_officers, skip=skip, limit=limit)

    # Current workload (currently assigned complaints)
    workload_rows = db.execute(
        select(
            Complaint.assigned_officer_id,
            func.count(Complaint.id).label("current_cnt"),
            func.count(
                case(
                    (
                        and_(
                            Complaint.due_at.is_not(None),
                            Complaint.due_at <= now_utc,
                            Complaint.status.notin_(TERMINAL_COMPLAINT_STATUSES),
                        ),
                        Complaint.id,
                    )
                )
            ).label("overdue_cnt"),
            func.count(case((Complaint.is_escalated.is_(True), Complaint.id))).label("esc_cnt"),
        )
        .where(Complaint.assigned_officer_id.in_(officer_ids))
        .group_by(Complaint.assigned_officer_id)
    ).all()
    workload_map = {row[0]: row for row in workload_rows}

    # Historical distinct complaints assigned during period via ComplaintAssignment
    assign_filters = [ComplaintAssignment.officer_id.in_(officer_ids)]
    assign_filters.extend(_apply_dt_bounds(ComplaintAssignment.assigned_at, start_dt, end_dt))
    assign_rows = db.execute(
        select(
            ComplaintAssignment.officer_id,
            func.count(distinct(ComplaintAssignment.complaint_id)),
        )
        .where(*assign_filters)
        .group_by(ComplaintAssignment.officer_id)
    ).all()
    assign_map = {row[0]: int(row[1]) for row in assign_rows}

    # Resolutions submitted by officer + average duration (resolved_at - complaint.created_at)
    res_filters = [Resolution.officer_id.in_(officer_ids)]
    res_filters.extend(_apply_dt_bounds(Resolution.resolved_at, start_dt, end_dt))
    duration_hours_expr = (
        func.extract("epoch", Resolution.resolved_at - Complaint.created_at) / 3600.0
    )
    res_rows = db.execute(
        select(
            Resolution.officer_id,
            func.count(Resolution.id).label("res_cnt"),
            func.avg(
                case(
                    (Resolution.resolved_at >= Complaint.created_at, duration_hours_expr),
                    else_=None,
                )
            ).label("avg_hours"),
        )
        .select_from(Resolution)
        .join(Complaint, Complaint.id == Resolution.complaint_id)
        .where(*res_filters)
        .group_by(Resolution.officer_id)
    ).all()
    res_map = {row[0]: row for row in res_rows}

    # Reopened complaints currently/historically assigned to officer
    reopen_filters = [
        ComplaintHistory.action_type == ComplaintActionType.REOPENED,
        Complaint.assigned_officer_id.in_(officer_ids),
    ]
    reopen_filters.extend(_apply_dt_bounds(ComplaintHistory.created_at, start_dt, end_dt))
    reopen_rows = db.execute(
        select(
            Complaint.assigned_officer_id,
            func.count(distinct(ComplaintHistory.complaint_id)),
        )
        .select_from(ComplaintHistory)
        .join(Complaint, Complaint.id == ComplaintHistory.complaint_id)
        .where(*reopen_filters)
        .group_by(Complaint.assigned_officer_id)
    ).all()
    reopen_map = {row[0]: int(row[1]) for row in reopen_rows}

    items: list[OfficerAnalyticsItem] = []
    for row in officer_rows:
        oid = row.id
        wl = workload_map.get(oid)
        total_assigned = assign_map.get(oid, 0)
        res_info = res_map.get(oid)
        resolved_cnt = int(res_info.res_cnt) if res_info else 0
        avg_hrs = (
            round(float(res_info.avg_hours), 2)
            if res_info and res_info.avg_hours is not None
            else None
        )
        items.append(
            OfficerAnalyticsItem(
                officer_id=oid,
                officer_name=row.full_name,
                department_id=row.department_id,
                department_name=row.department_name,
                is_active=row.is_active,
                currently_assigned_complaints=int(wl.current_cnt) if wl else 0,
                total_assigned_complaints=total_assigned,
                resolved_complaints=resolved_cnt,
                reopened_complaints=reopen_map.get(oid, 0),
                active_overdue_complaints=int(wl.overdue_cnt) if wl else 0,
                escalated_complaints=int(wl.esc_cnt) if wl else 0,
                average_resolution_hours=avg_hrs,
                resolution_rate=_pct(resolved_cnt, total_assigned) if total_assigned > 0 else None,
            )
        )

    return OfficerAnalyticsResponse(
        items=items,
        total=total_officers,
        skip=skip,
        limit=limit,
    )


def get_resolution_analytics(
    db: Session,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
) -> ResolutionAnalyticsResponse:
    """Return resolution cycle counts, durations, and groupings by department, officer, and day."""
    start_dt, end_dt = _normalize_date_range(start_date, end_date)
    res_filters = _apply_dt_bounds(Resolution.resolved_at, start_dt, end_dt)
    duration_hours_expr = (
        func.extract("epoch", Resolution.resolved_at - Complaint.created_at) / 3600.0
    )

    totals = db.execute(
        select(
            func.count(Resolution.id).label("total_res"),
            func.count(distinct(Resolution.complaint_id)).label("distinct_complaints"),
            func.avg(
                case(
                    (Resolution.resolved_at >= Complaint.created_at, duration_hours_expr),
                    else_=None,
                )
            ).label("avg_hours"),
        )
        .select_from(Resolution)
        .join(Complaint, Complaint.id == Resolution.complaint_id)
        .where(*res_filters)
    ).one()

    reopen_filters = [ComplaintHistory.action_type == ComplaintActionType.REOPENED]
    reopen_filters.extend(_apply_dt_bounds(ComplaintHistory.created_at, start_dt, end_dt))
    reopened_count = int(
        db.scalar(select(func.count(ComplaintHistory.id)).where(*reopen_filters)) or 0
    )

    dept_rows = db.execute(
        select(Department.id, Department.name, func.count(Resolution.id))
        .select_from(Resolution)
        .join(Complaint, Complaint.id == Resolution.complaint_id)
        .outerjoin(Department, Department.id == Complaint.department_id)
        .where(*res_filters)
        .group_by(Department.id, Department.name)
        .order_by(func.count(Resolution.id).desc())
    ).all()

    off_rows = db.execute(
        select(User.id, User.full_name, func.count(Resolution.id))
        .select_from(Resolution)
        .join(User, User.id == Resolution.officer_id)
        .where(*res_filters)
        .group_by(User.id, User.full_name)
        .order_by(func.count(Resolution.id).desc())
    ).all()

    day_bucket = func.date_trunc("day", Resolution.resolved_at)
    trend_rows = db.execute(
        select(day_bucket.label("period"), func.count(Resolution.id))
        .where(*res_filters)
        .group_by(day_bucket)
        .order_by(day_bucket.asc())
    ).all()

    return ResolutionAnalyticsResponse(
        total_resolutions=int(totals.total_res),
        total_complaints_with_resolution=int(totals.distinct_complaints),
        reopened_after_resolution_count=reopened_count,
        average_resolution_hours=(
            round(float(totals.avg_hours), 2) if totals.avg_hours is not None else None
        ),
        by_department=[
            ResolutionDepartmentItem(
                department_id=row[0],
                department_name=row[1] or "Unassigned",
                resolution_count=int(row[2]),
            )
            for row in dept_rows
        ],
        by_officer=[
            ResolutionOfficerItem(
                officer_id=row[0],
                officer_name=row[1],
                resolution_count=int(row[2]),
            )
            for row in off_rows
        ],
        over_time=[
            ResolutionTrendItem(
                period=row[0].date().isoformat(),
                resolution_count=int(row[1]),
            )
            for row in trend_rows
        ],
    )


def get_feedback_analytics(
    db: Session,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
) -> FeedbackAnalyticsResponse:
    """Return citizen feedback counts, ratings (positive >= 4, negative <= 2), and groupings."""
    start_dt, end_dt = _normalize_date_range(start_date, end_date)
    fb_filters = _apply_dt_bounds(Feedback.created_at, start_dt, end_dt)

    summary = db.execute(
        select(
            func.count(Feedback.id).label("total"),
            func.avg(Feedback.rating).label("avg_rating"),
            func.count(case((Feedback.rating >= 4, Feedback.id))).label("positive"),
            func.count(case((Feedback.rating <= 2, Feedback.id))).label("negative"),
        ).where(*fb_filters)
    ).one()

    rating_rows = db.execute(
        select(Feedback.rating, func.count(Feedback.id))
        .where(*fb_filters)
        .group_by(Feedback.rating)
    ).all()
    rating_map = {int(row[0]): int(row[1]) for row in rating_rows}

    dept_rows = db.execute(
        select(
            Department.id,
            Department.name,
            func.count(Feedback.id),
            func.avg(Feedback.rating),
        )
        .select_from(Feedback)
        .join(Complaint, Complaint.id == Feedback.complaint_id)
        .outerjoin(Department, Department.id == Complaint.department_id)
        .where(*fb_filters)
        .group_by(Department.id, Department.name)
        .order_by(func.count(Feedback.id).desc())
    ).all()

    off_rows = db.execute(
        select(
            User.id,
            User.full_name,
            func.count(Feedback.id),
            func.avg(Feedback.rating),
        )
        .select_from(Feedback)
        .join(Resolution, Resolution.id == Feedback.resolution_id)
        .join(User, User.id == Resolution.officer_id)
        .where(*fb_filters)
        .group_by(User.id, User.full_name)
        .order_by(func.count(Feedback.id).desc())
    ).all()

    day_bucket = func.date_trunc("day", Feedback.created_at)
    trend_rows = db.execute(
        select(day_bucket, func.count(Feedback.id), func.avg(Feedback.rating))
        .where(*fb_filters)
        .group_by(day_bucket)
        .order_by(day_bucket.asc())
    ).all()

    return FeedbackAnalyticsResponse(
        total_feedback=int(summary.total),
        average_rating=(
            round(float(summary.avg_rating), 2) if summary.avg_rating is not None else None
        ),
        positive_feedback_count=int(summary.positive),
        negative_feedback_count=int(summary.negative),
        rating_distribution=[
            FeedbackRatingBucket(rating=r, count=rating_map.get(r, 0))
            for r in range(1, 6)
        ],
        by_department=[
            FeedbackDepartmentItem(
                department_id=row[0],
                department_name=row[1] or "Unassigned",
                feedback_count=int(row[2]),
                average_rating=round(float(row[3]), 2) if row[3] is not None else None,
            )
            for row in dept_rows
        ],
        by_officer=[
            FeedbackOfficerItem(
                officer_id=row[0],
                officer_name=row[1],
                feedback_count=int(row[2]),
                average_rating=round(float(row[3]), 2) if row[3] is not None else None,
            )
            for row in off_rows
        ],
        over_time=[
            FeedbackTrendItem(
                period=row[0].date().isoformat(),
                feedback_count=int(row[1]),
                average_rating=round(float(row[2]), 2) if row[2] is not None else None,
            )
            for row in trend_rows
        ],
    )


def _bucket_start(d: date, interval: str) -> date:
    """Normalize a date to the start of its day, ISO week (Monday), or month."""
    if interval == "day":
        return d
    if interval == "week":
        return d - timedelta(days=d.weekday())
    return d.replace(day=1)


def _next_bucket(d: date, interval: str) -> date:
    """Advance a bucket start date by one day, week, or month."""
    if interval == "day":
        return d + timedelta(days=1)
    if interval == "week":
        return d + timedelta(days=7)
    if d.month == 12:
        return date(d.year + 1, 1, 1)
    return date(d.year, d.month + 1, 1)


def get_complaint_trends(
    db: Session,
    interval: str = "day",
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
) -> ComplaintTrendResponse:
    """Return chronological submitted, resolved, and reopened counts grouped by day/week/month."""
    normalized_interval = interval.strip().lower()
    if normalized_interval not in _VALID_TREND_INTERVALS:
        raise AppException(
            "interval must be one of: day, week, month.",
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            error_code="VALIDATION_ERROR",
        )

    start_dt, end_dt = _normalize_date_range(start_date, end_date)

    sub_bucket = func.date_trunc(normalized_interval, Complaint.created_at)
    sub_rows = db.execute(
        select(sub_bucket, func.count(Complaint.id))
        .where(*_apply_dt_bounds(Complaint.created_at, start_dt, end_dt))
        .group_by(sub_bucket)
    ).all()
    sub_map = {row[0].date(): int(row[1]) for row in sub_rows}

    res_bucket = func.date_trunc(normalized_interval, Resolution.resolved_at)
    res_rows = db.execute(
        select(res_bucket, func.count(Resolution.id))
        .where(*_apply_dt_bounds(Resolution.resolved_at, start_dt, end_dt))
        .group_by(res_bucket)
    ).all()
    res_map = {row[0].date(): int(row[1]) for row in res_rows}

    reo_bucket = func.date_trunc(normalized_interval, ComplaintHistory.created_at)
    reo_rows = db.execute(
        select(reo_bucket, func.count(ComplaintHistory.id))
        .where(
            ComplaintHistory.action_type == ComplaintActionType.REOPENED,
            *_apply_dt_bounds(ComplaintHistory.created_at, start_dt, end_dt),
        )
        .group_by(reo_bucket)
    ).all()
    reo_map = {row[0].date(): int(row[1]) for row in reo_rows}

    if start_date is not None and end_date is not None:
        buckets: list[date] = []
        cursor = _bucket_start(start_date, normalized_interval)
        last_bucket = _bucket_start(end_date, normalized_interval)
        while cursor <= last_bucket and len(buckets) < 1000:
            buckets.append(cursor)
            cursor = _next_bucket(cursor, normalized_interval)
    else:
        buckets = sorted(set(sub_map.keys()) | set(res_map.keys()) | set(reo_map.keys()))

    items = [
        ComplaintTrendPoint(
            period=b.isoformat(),
            submitted_count=sub_map.get(b, 0),
            resolved_count=res_map.get(b, 0),
            reopened_count=reo_map.get(b, 0),
        )
        for b in buckets
    ]
    return ComplaintTrendResponse(interval=normalized_interval, items=items)


def get_geographic_distribution(
    db: Session,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    precision: Optional[int] = None,
    skip: int = 0,
    limit: int = 200,
) -> GeographicComplaintResponse:
    """Return bounded valid GPS coordinates (never exposing citizen personal info) + optional grid clusters."""
    start_dt, end_dt = _normalize_date_range(start_date, end_date)
    geo_filters = [
        Complaint.latitude.is_not(None),
        Complaint.longitude.is_not(None),
        Complaint.latitude >= -90.0,
        Complaint.latitude <= 90.0,
        Complaint.longitude >= -180.0,
        Complaint.longitude <= 180.0,
        *_apply_dt_bounds(Complaint.created_at, start_dt, end_dt),
    ]

    total = int(
        db.scalar(select(func.count(Complaint.id)).where(*geo_filters)) or 0
    )

    point_rows = db.execute(
        select(
            Complaint.id,
            Complaint.latitude,
            Complaint.longitude,
            Complaint.status,
            Complaint.final_priority,
            Department.name.label("dept_name"),
            Category.name.label("cat_name"),
        )
        .outerjoin(Department, Department.id == Complaint.department_id)
        .outerjoin(Category, Category.id == Complaint.category_id)
        .where(*geo_filters)
        .order_by(Complaint.id.desc())
        .offset(skip)
        .limit(limit)
    ).all()

    points = [
        GeographicComplaintPoint(
            complaint_id=row.id,
            latitude=float(row.latitude),
            longitude=float(row.longitude),
            status=row.status,
            priority=row.final_priority,
            department_name=row.dept_name,
            category_name=row.cat_name,
        )
        for row in point_rows
    ]

    clusters: list[GeographicClusterBucket] = []
    if precision is not None:
        lat_round = func.round(cast(Complaint.latitude, Numeric), precision)
        lon_round = func.round(cast(Complaint.longitude, Numeric), precision)
        cluster_rows = db.execute(
            select(lat_round, lon_round, func.count(Complaint.id))
            .where(*geo_filters)
            .group_by(lat_round, lon_round)
            .order_by(func.count(Complaint.id).desc())
            .limit(200)
        ).all()
        clusters = [
            GeographicClusterBucket(
                latitude=float(row[0]),
                longitude=float(row[1]),
                complaint_count=int(row[2]),
            )
            for row in cluster_rows
        ]

    return GeographicComplaintResponse(
        total=total,
        skip=skip,
        limit=limit,
        precision=precision,
        points=points,
        clusters=clusters,
    )


def _summarize_task_runs(
    db: Session,
    task_type: AITaskType,
    start_dt: Optional[datetime],
    end_dt: Optional[datetime],
) -> dict:
    """Aggregate real AIAnalysis rows for a task_type without fabricating unavailable stats."""
    filters = [AIAnalysis.task_type == task_type, *_apply_dt_bounds(AIAnalysis.created_at, start_dt, end_dt)]
    rows = db.scalars(select(AIAnalysis).where(*filters)).all()
    if not rows:
        return {
            "total": 0,
            "completed": 0,
            "failed": 0,
            "placeholder": 0,
            "real": 0,
            "avg_conf": None,
            "avg_ms": None,
            "latest_version": None,
        }

    completed = sum(1 for r in rows if r.status == AIAnalysisStatus.COMPLETED)
    failed = sum(1 for r in rows if r.status == AIAnalysisStatus.FAILED)
    placeholder = sum(1 for r in rows if r.is_placeholder)
    real = sum(1 for r in rows if not r.is_placeholder)
    conf_vals = [float(r.confidence_score) for r in rows if r.confidence_score is not None and not r.is_placeholder]
    ms_vals = [
        float(r.details["inference_ms"])
        for r in rows
        if isinstance(r.details, dict)
        and isinstance(r.details.get("inference_ms"), (int, float))
        and not r.is_placeholder
    ]
    latest = max(rows, key=lambda r: (r.created_at, r.id))
    return {
        "total": len(rows),
        "completed": completed,
        "failed": failed,
        "placeholder": placeholder,
        "real": real,
        "avg_conf": round(sum(conf_vals) / len(conf_vals), 4) if conf_vals else None,
        "avg_ms": round(sum(ms_vals) / len(ms_vals), 2) if ms_vals else None,
        "latest_version": latest.model_version,
    }


def get_ai_operational_analytics(
    db: Session,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
) -> AIAnalyticsOverviewResponse:
    """Return verified AI operational configuration and real recorded inference statistics."""
    start_dt, end_dt = _normalize_date_range(start_date, end_date)
    comp_filters = _apply_dt_bounds(Complaint.created_at, start_dt, end_dt)
    ai_filters = _apply_dt_bounds(AIAnalysis.created_at, start_dt, end_dt)

    total_complaints = int(
        db.scalar(select(func.count(Complaint.id)).where(*comp_filters)) or 0
    )
    ai_cat_count = int(
        db.scalar(
            select(func.count(Complaint.id)).where(
                *comp_filters,
                Complaint.ai_suggested_category_id.is_not(None),
            )
        )
        or 0
    )
    ai_prio_count = int(
        db.scalar(
            select(func.count(Complaint.id)).where(
                *comp_filters,
                Complaint.ai_suggested_priority.is_not(None),
            )
        )
        or 0
    )
    total_ai_rows = int(
        db.scalar(select(func.count(AIAnalysis.id)).where(*ai_filters)) or 0
    )

    xlmr_stats = _summarize_task_runs(db, AITaskType.TEXT_CLASSIFICATION, start_dt, end_dt)
    dup_stats = _summarize_task_runs(db, AITaskType.DUPLICATE_DETECTION, start_dt, end_dt)
    prio_stats = _summarize_task_runs(db, AITaskType.PRIORITY_PREDICTION, start_dt, end_dt)
    img_stats = _summarize_task_runs(db, AITaskType.IMAGE_DETECTION, start_dt, end_dt)

    xlmr_configured = bool(
        settings.AI_TEXT_MODEL_PATH.strip() and Path(settings.AI_TEXT_MODEL_PATH.strip()).is_dir()
    )
    e5_configured = bool(
        settings.AI_DUPLICATE_MODEL_PATH.strip()
        and Path(settings.AI_DUPLICATE_MODEL_PATH.strip()).is_dir()
    )
    dbscan_available = importlib.util.find_spec("sklearn") is not None

    models = [
        AIModelOperationalStatus(
            model_key="xlmr_text_classification",
            display_name="XLM-RoBERTa Multilingual Text Classifier",
            integration_status="integrated",
            runtime_mode=settings.AI_TEXT_MODE,
            model_configured=xlmr_configured,
            model_version=xlmr_stats["latest_version"] or "xlm-roberta-base-scms",
            total_recorded_runs=xlmr_stats["total"],
            completed_runs=xlmr_stats["completed"],
            failed_runs=xlmr_stats["failed"],
            placeholder_runs=xlmr_stats["placeholder"],
            real_runs=xlmr_stats["real"],
            average_confidence_score=xlmr_stats["avg_conf"],
            average_inference_ms=xlmr_stats["avg_ms"],
            notes="Provides advisory category recommendations (EN/UR/Roman-UR); never overrides citizen category automatically.",
        ),
        AIModelOperationalStatus(
            model_key="e5_duplicate_detection",
            display_name="Multilingual E5 v2.1 Semantic Duplicate Detector",
            integration_status="integrated",
            runtime_mode=settings.AI_DUPLICATE_MODE,
            model_configured=e5_configured,
            model_version=dup_stats["latest_version"] or "civic-dup-e5-qp_swapped-cosentloss-v2.1",
            total_recorded_runs=dup_stats["total"],
            completed_runs=dup_stats["completed"],
            failed_runs=dup_stats["failed"],
            placeholder_runs=dup_stats["placeholder"],
            real_runs=dup_stats["real"],
            average_confidence_score=dup_stats["avg_conf"],
            average_inference_ms=dup_stats["avg_ms"],
            notes="Flags candidate duplicates with incident_date conflict suppression and mandatory human review; never auto-merges.",
        ),
        AIModelOperationalStatus(
            model_key="dbscan_hotspot_detection",
            display_name="DBSCAN Geographic Hotspot Detector",
            integration_status="integrated",
            runtime_mode="real",
            model_configured=dbscan_available,
            model_version="scikit-learn-dbscan-haversine",
            total_recorded_runs=0,
            completed_runs=0,
            failed_runs=0,
            placeholder_runs=0,
            real_runs=0,
            average_confidence_score=None,
            average_inference_ms=None,
            notes=(
                f"On-demand haversine spatial clustering via /admin/analytics/hotspots "
                f"(eps_km={settings.HOTSPOT_DBSCAN_EPS_KM}, min_samples={settings.HOTSPOT_DBSCAN_MIN_SAMPLES}); "
                "does not write per-complaint AIAnalysis rows."
            ),
        ),
        AIModelOperationalStatus(
            model_key="xgboost_priority_prediction",
            display_name="XGBoost Priority Predictor",
            integration_status="not_integrated",
            runtime_mode=settings.AI_PRIORITY_MODE,
            model_configured=False,
            model_version=prio_stats["latest_version"],
            total_recorded_runs=prio_stats["total"],
            completed_runs=prio_stats["completed"],
            failed_runs=prio_stats["failed"],
            placeholder_runs=prio_stats["placeholder"],
            real_runs=prio_stats["real"],
            average_confidence_score=prio_stats["avg_conf"],
            average_inference_ms=prio_stats["avg_ms"],
            notes="Not integrated yet; awaiting partner XGBoost model. Complaints safely default to medium priority.",
        ),
        AIModelOperationalStatus(
            model_key="yolo_image_detection",
            display_name="YOLO Image Issue Detector",
            integration_status="not_integrated",
            runtime_mode=settings.AI_IMAGE_MODE,
            model_configured=False,
            model_version=img_stats["latest_version"],
            total_recorded_runs=img_stats["total"],
            completed_runs=img_stats["completed"],
            failed_runs=img_stats["failed"],
            placeholder_runs=img_stats["placeholder"],
            real_runs=img_stats["real"],
            average_confidence_score=img_stats["avg_conf"],
            average_inference_ms=img_stats["avg_ms"],
            notes="Not integrated yet; awaiting partner YOLO model. Complaint and resolution image uploads operate normally.",
        ),
    ]

    return AIAnalyticsOverviewResponse(
        total_complaints=total_complaints,
        complaints_with_ai_suggested_category=ai_cat_count,
        complaints_with_ai_suggested_priority=ai_prio_count,
        total_ai_analysis_records=total_ai_rows,
        models=models,
        notice=(
            "Counts and averages reflect actual recorded database inference runs (not offline training benchmarks); "
            "offline model card accuracy metrics are documented separately."
        ),
    )


def get_duplicate_analytics(
    db: Session,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
) -> DuplicateAnalyticsResponse:
    """Aggregate real duplicate_matches and duplicate_detection audit counts."""
    start_dt, end_dt = _normalize_date_range(start_date, end_date)
    match_filters = _apply_dt_bounds(DuplicateMatch.created_at, start_dt, end_dt)

    src_alias = aliased(Complaint)
    matched_alias = aliased(Complaint)

    summary = db.execute(
        select(
            func.count(DuplicateMatch.id).label("total"),
            func.count(
                case((DuplicateMatch.review_status == DuplicateReviewStatus.FLAGGED, DuplicateMatch.id))
            ).label("flagged"),
            func.count(
                case(
                    (
                        DuplicateMatch.review_status == DuplicateReviewStatus.CONFIRMED_DUPLICATE,
                        DuplicateMatch.id,
                    )
                )
            ).label("confirmed"),
            func.count(
                case((DuplicateMatch.review_status == DuplicateReviewStatus.DISMISSED, DuplicateMatch.id))
            ).label("dismissed"),
            func.count(
                case((DuplicateMatch.is_placeholder.is_(True), DuplicateMatch.id))
            ).label("placeholder_cnt"),
            func.count(
                case((DuplicateMatch.is_placeholder.is_(False), DuplicateMatch.id))
            ).label("real_cnt"),
            func.avg(DuplicateMatch.similarity_score).label("avg_sim"),
            func.count(
                case(
                    (
                        or_(
                            src_alias.incident_date.is_(None),
                            matched_alias.incident_date.is_(None),
                        ),
                        DuplicateMatch.id,
                    )
                )
            ).label("uncertain_date"),
        )
        .select_from(DuplicateMatch)
        .join(src_alias, DuplicateMatch.complaint_id == src_alias.id)
        .join(matched_alias, DuplicateMatch.matched_complaint_id == matched_alias.id)
        .where(*match_filters)
    ).one()

    ai_rows = db.scalars(
        select(AIAnalysis).where(
            AIAnalysis.task_type == AITaskType.DUPLICATE_DETECTION,
            *_apply_dt_bounds(AIAnalysis.created_at, start_dt, end_dt),
        )
    ).all()

    conflicts_suppressed = 0
    for row in ai_rows:
        if isinstance(row.details, dict):
            cnt = row.details.get("date_conflicts_skipped_count")
            if isinstance(cnt, int):
                conflicts_suppressed += cnt

    avg_sim_raw = summary.avg_sim
    return DuplicateAnalyticsResponse(
        total_matches=int(summary.total or 0),
        flagged_count=int(summary.flagged or 0),
        confirmed_duplicate_count=int(summary.confirmed or 0),
        dismissed_count=int(summary.dismissed or 0),
        uncertain_date_matches_count=int(summary.uncertain_date or 0),
        placeholder_matches_count=int(summary.placeholder_cnt or 0),
        real_matches_count=int(summary.real_cnt or 0),
        average_similarity_score=round(float(avg_sim_raw), 4) if avg_sim_raw is not None else None,
        total_detection_runs=len(ai_rows),
        completed_detection_runs=sum(1 for r in ai_rows if r.status == AIAnalysisStatus.COMPLETED),
        failed_detection_runs=sum(1 for r in ai_rows if r.status == AIAnalysisStatus.FAILED),
        date_conflicts_suppressed_count=conflicts_suppressed,
    )
