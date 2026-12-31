"""Reporting posts, and the moderators' side of it.

Anyone signed in can report a post. The /admin endpoints are for moderators only: accounts with
is_admin set in the database, or whose username is listed in ADMIN_USERNAMES.
"""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends

from app.core.deps import AdminUser, CurrentUser, DbSession
from app.core.rate_limit import rate_limit
from app.schemas.common import Page
from app.schemas.report import (
    DecisionIn,
    DecisionOut,
    ModerationSummary,
    ReportAck,
    ReportCase,
    ReportCreate,
    RestrictedAccount,
)
from app.services import report_service
from app.services.human_check import RequireHuman
from app.utils.pagination import PageParams, page_params

reports = APIRouter(prefix="/posts", tags=["Moderation"])
admin = APIRouter(prefix="/admin", tags=["Moderation"])

Pagination = Annotated[PageParams, Depends(page_params)]


@reports.post(
    "/{post_id}/report",
    response_model=ReportAck,
    summary="Report a post to the moderators",
    description=(
        "The author is emailed that the post was reported (never by whom) and the moderators get the details. "
        "Reporting the same post twice does nothing. Once enough different people report a post it is hidden "
        "until a moderator decides."
    ),
    dependencies=[RequireHuman, Depends(rate_limit("report", limit=10, window=3600))],
)
def report_post(post_id: int, data: ReportCreate, db: DbSession, user: CurrentUser) -> ReportAck:
    return report_service.create(db, user, post_id, data)


@admin.get("/summary", response_model=ModerationSummary, summary="How many reports are waiting")
def summary(db: DbSession, _admin: AdminUser) -> ModerationSummary:
    return report_service.summary(db)


@admin.get(
    "/reports",
    response_model=Page[ReportCase],
    summary="Reports to review",
    description="status=open groups every open report on the same post into one case; resolved lists past decisions.",
)
def list_reports(
    db: DbSession,
    moderator: AdminUser,
    params: Pagination,
    status: Literal["open", "resolved"] = "open",
) -> Page[ReportCase]:
    return report_service.list_cases(db, moderator, status, params)


@admin.get("/reports/{report_id}", response_model=ReportCase, summary="One report and the others on the same post")
def get_report(report_id: int, db: DbSession, moderator: AdminUser) -> ReportCase:
    return report_service.get_case(db, moderator, report_id)


@admin.post(
    "/reports/{report_id}/decision",
    response_model=DecisionOut,
    summary="Decide a case",
    dependencies=[RequireHuman],
    description=(
        "Closes every open report on the same post. remove_post deletes it; otherwise a hidden post is shown again. "
        "author_action restricts the author from publishing for restrict_days, or suspends the account. "
        "The note is emailed to the author."
    ),
)
def decide(report_id: int, data: DecisionIn, db: DbSession, moderator: AdminUser) -> DecisionOut:
    return report_service.decide(db, moderator, report_id, data)


@admin.get("/restricted", response_model=list[RestrictedAccount], summary="Restricted and suspended accounts")
def restricted(db: DbSession, _admin: AdminUser) -> list[RestrictedAccount]:
    return report_service.restricted_accounts(db)


@admin.post(
    "/users/{user_id}/lift",
    response_model=RestrictedAccount,
    summary="End a restriction or suspension",
    dependencies=[RequireHuman],
)
def lift(user_id: int, db: DbSession, _admin: AdminUser) -> RestrictedAccount:
    return report_service.lift(db, user_id)


# ------------------------------------------------------------ Security & Abuse Center

from pydantic import BaseModel, Field  # noqa: E402

from app.services import security_admin_service  # noqa: E402


class SecurityUserActionIn(BaseModel):
    action: Literal["mark_legitimate", "set_trust", "warn", "restrict", "temp_suspend", "perm_suspend", "restore"]
    reason: str | None = Field(default=None, max_length=500)
    days: int = Field(default=7, ge=1, le=365)
    trust_level: Literal["new", "regular", "trusted"] | None = None


class SecurityPostActionIn(BaseModel):
    action: Literal["restore", "hide", "remove"]
    reason: str | None = Field(default=None, max_length=500)


@admin.get("/security/overview", summary="Flagged accounts, suspicious posts, repeated domains and event counts")
def security_overview(db: DbSession, _admin: AdminUser) -> dict:
    return security_admin_service.overview(db)


@admin.get("/security/events", summary="Recent anti-abuse security events timeline")
def security_events_list(
    db: DbSession,
    _admin: AdminUser,
    event_type: str | None = None,
    limit: int = 50,
) -> list[dict]:
    return security_admin_service.list_events(db, event_type=event_type, limit=limit)


@admin.get("/security/audit-logs", summary="Moderation and security audit trail")
def security_audit_logs(db: DbSession, _admin: AdminUser, limit: int = 50) -> list[dict]:
    return security_admin_service.list_audit_logs(db, limit=limit)


@admin.post(
    "/security/users/{user_id}/action",
    summary="Take an audited security action on an account",
    dependencies=[RequireHuman],
)
def security_user_action(
    user_id: int, data: SecurityUserActionIn, db: DbSession, moderator: AdminUser
) -> dict:
    return security_admin_service.user_action(
        db,
        moderator,
        user_id,
        action=data.action,
        reason=data.reason,
        days=data.days,
        trust_level=data.trust_level,
    )


@admin.post(
    "/security/posts/{post_id}/action",
    summary="Take an audited security action on a post",
    dependencies=[RequireHuman],
)
def security_post_action(
    post_id: int, data: SecurityPostActionIn, db: DbSession, moderator: AdminUser
) -> dict:
    return security_admin_service.post_action(
        db,
        moderator,
        post_id,
        action=data.action,
        reason=data.reason,
    )


class AppealDecisionIn(BaseModel):
    decision: Literal["approved", "rejected"]
    note: str | None = Field(default=None, max_length=1000)


@admin.get("/security/appeals", summary="List moderation appeals")
def security_appeals_list(
    db: DbSession,
    _admin: AdminUser,
    status: str | None = "open",
    limit: int = 50,
) -> list[dict]:
    return security_admin_service.list_appeals(db, status=status, limit=limit)


@admin.post(
    "/security/appeals/{appeal_id}/resolve",
    summary="Approve or reject a moderation appeal",
    dependencies=[RequireHuman],
)
def security_appeal_resolve(
    appeal_id: int, data: AppealDecisionIn, db: DbSession, moderator: AdminUser
) -> dict:
    return security_admin_service.resolve_appeal(
        db, moderator, appeal_id, decision=data.decision, note=data.note
    )

