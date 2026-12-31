import json
from typing import Annotated

from fastapi import APIRouter, Depends, File, Query, Request, Response, UploadFile, status

from app.api.v1.auth import challenge_out, token_response
from app.core.config import settings
from app.core.deps import CurrentUser, DbSession, OptionalUser, SessionFamily
from app.core.rate_limit import client_ip, rate_limit
from app.schemas.auth import PasswordChangeOut, TokenOut
from app.schemas.comment import ReplyOut
from app.schemas.common import MessageOut, Page
from app.schemas.post import PostOut
from app.schemas.security import (
    HumanPassOut,
    PasswordConfirm,
    RecoveryCodesOut,
    TwoFactorCodeIn,
    TwoFactorDisableIn,
    TwoFactorSetupOut,
)
from app.schemas.user import (
    ALLOWED_SKILLS,
    AccountDelete,
    EmailChangeOut,
    EmailUpdate,
    FollowState,
    GitHubPreferencesIn,
    IdentityOut,
    InterestsUpdate,
    MeOut,
    PasswordUpdate,
    ProfileOut,
    ProfileUpdate,
    SessionOut,
    SettingsOut,
    SettingsUpdate,
    UserCard,
    UsernameUpdate,
)
from app.schemas.verification import VerifyCodeIn
from app.services import (
    auth_service,
    block_service,
    comment_service,
    github_profile_service,
    identity_service,
    media_service,
    post_service,
    presenters,
    turnstile_service,
    two_factor_service,
    user_service,
)
from app.services import human_check as human_check_service
from app.services.human_check import RequireHuman
from app.utils.pagination import PageParams, page_params

router = APIRouter(prefix="/users", tags=["Users"])
Pagination = Annotated[PageParams, Depends(page_params)]


# ------------------------------------------------------------ the signed-in user


@router.post(
    "/me/human-check",
    response_model=HumanPassOut,
    summary="Trade a Turnstile token for a 30-minute human pass",
    description=(
        "Likes, follows, reposts, reports, uploads, drafts and profile edits need the pass in the "
        "X-ArabDev-Human header when Turnstile is configured. Without it they answer 403 human_check_required."
    ),
    dependencies=[
        Depends(rate_limit("human_check", limit=60, window=3600)),
        Depends(turnstile_service.guard("human_check")),
    ],
)
def human_check(user: CurrentUser, family: SessionFamily, response: Response) -> HumanPassOut:
    response.headers["Cache-Control"] = "no-store"
    token, expires_in = human_check_service.issue(user, family)
    return HumanPassOut(token=token, expires_in=expires_in)


@router.get("/me", response_model=MeOut, summary="The signed-in account")
def me(db: DbSession, user: CurrentUser) -> MeOut:
    return presenters.me_out(db, user)


@router.patch(
    "/me/profile",
    response_model=MeOut,
    summary="Update display name, bio, location and website",
    dependencies=[RequireHuman],
)
def update_profile(data: ProfileUpdate, db: DbSession, user: CurrentUser) -> MeOut:
    return presenters.me_out(db, user_service.update_profile(db, user, data))


@router.patch("/me/username", response_model=MeOut, summary="Change username", dependencies=[RequireHuman])
def update_username(data: UsernameUpdate, db: DbSession, user: CurrentUser) -> MeOut:
    return presenters.me_out(db, user_service.update_username(db, user, data.username))


@router.post(
    "/me/email",
    response_model=EmailChangeOut,
    summary="Change email; confirmed with a code sent to the new address",
    dependencies=[
        Depends(rate_limit("email_change", limit=10, window=900)),
        Depends(turnstile_service.guard("email_change")),
    ],
)
def update_email(data: EmailUpdate, db: DbSession, user: CurrentUser, request: Request) -> EmailChangeOut:
    if settings.email_codes_required:
        challenge = user_service.start_email_change(db, user, data.email, data.current_password, ip=client_ip(request))
        return EmailChangeOut(status="verification_required", challenge=challenge_out(challenge))
    updated = user_service.update_email(db, user, data.email, data.current_password)
    return EmailChangeOut(status="updated", user=presenters.me_out(db, updated))


@router.post(
    "/me/email/verify",
    response_model=MeOut,
    summary="Confirm a new email address with the emailed code",
    dependencies=[Depends(rate_limit("verify", limit=20, window=300))],
)
def verify_email(data: VerifyCodeIn, db: DbSession, user: CurrentUser) -> MeOut:
    return presenters.me_out(db, user_service.complete_email_change(db, user, data.challenge_id, data.code))


@router.post(
    "/me/password",
    response_model=PasswordChangeOut,
    summary="Change password; confirmed with a code, then signs out other sessions",
    dependencies=[
        Depends(rate_limit("password_change", limit=10, window=900)),
        Depends(turnstile_service.guard("password_change")),
    ],
)
def change_password(
    data: PasswordUpdate, db: DbSession, user: CurrentUser, request: Request, response: Response
) -> PasswordChangeOut:
    if settings.email_codes_required:
        challenge = auth_service.start_password_change(
            db, user, data.current_password, data.new_password, ip=client_ip(request)
        )
        return PasswordChangeOut(status="verification_required", challenge=challenge_out(challenge))
    auth_service.change_password(db, user, data.current_password, data.new_password)
    issued = auth_service.issue_tokens(db, user, remember=True, user_agent=request.headers.get("user-agent"))
    return PasswordChangeOut(status="updated", tokens=token_response(db, response, issued))


@router.post(
    "/me/password/verify",
    response_model=TokenOut,
    summary="Confirm a new password with the emailed code",
    dependencies=[Depends(rate_limit("verify", limit=20, window=300))],
)
def verify_password(
    data: VerifyCodeIn, db: DbSession, user: CurrentUser, request: Request, response: Response
) -> TokenOut:
    auth_service.complete_password_change(db, user, data.challenge_id, data.code)
    issued = auth_service.issue_tokens(db, user, remember=True, user_agent=request.headers.get("user-agent"))
    return token_response(db, response, issued)


# ------------------------------------------------------------ two-factor sign-in

_two_factor_limit = [RequireHuman, Depends(rate_limit("two_factor", limit=10, window=900))]


@router.post(
    "/me/two-factor/setup",
    response_model=TwoFactorSetupOut,
    summary="Start setting up an authenticator app (needs the password)",
    dependencies=_two_factor_limit,
)
def start_two_factor(data: PasswordConfirm, db: DbSession, user: CurrentUser) -> TwoFactorSetupOut:
    setup = two_factor_service.start_setup(db, user, data.password)
    return TwoFactorSetupOut(secret=setup.secret, otpauth_uri=setup.otpauth_uri, qr_code=setup.qr_code)


@router.post(
    "/me/two-factor/enable",
    response_model=RecoveryCodesOut,
    summary="Turn it on with a first code from the app; returns the recovery codes once",
    dependencies=_two_factor_limit,
)
def enable_two_factor(data: TwoFactorCodeIn, db: DbSession, user: CurrentUser) -> RecoveryCodesOut:
    codes = two_factor_service.enable(db, user, data.code)
    auth_service.notify_security(db, user, "two_factor_enabled")
    return RecoveryCodesOut(recovery_codes=codes)


@router.post(
    "/me/two-factor/disable",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Turn it off (needs the password and a code)",
    dependencies=_two_factor_limit,
)
def disable_two_factor(data: TwoFactorDisableIn, db: DbSession, user: CurrentUser) -> Response:
    was_on = two_factor_service.is_enabled(user)
    two_factor_service.disable(db, user, data.password, data.code)
    if was_on:
        auth_service.notify_security(db, user, "two_factor_disabled")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/me/two-factor/recovery-codes",
    response_model=RecoveryCodesOut,
    summary="Replace the recovery codes (the old ones stop working)",
    dependencies=_two_factor_limit,
)
def new_recovery_codes(data: PasswordConfirm, db: DbSession, user: CurrentUser) -> RecoveryCodesOut:
    codes = two_factor_service.regenerate_recovery_codes(db, user, data.password)
    auth_service.notify_security(db, user, "recovery_codes_regenerated")
    return RecoveryCodesOut(recovery_codes=codes)


# ------------------------------------------------------------ blocked accounts


@router.get("/me/blocked", response_model=Page[UserCard], summary="Accounts you have blocked")
def blocked_accounts(db: DbSession, user: CurrentUser, params: Pagination) -> Page[UserCard]:
    return block_service.list_blocked(db, user, params)


@router.post(
    "/{user_id}/block",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Block an account (also ends follows in both directions)",
    dependencies=[RequireHuman, Depends(rate_limit("block", limit=60, window=3600))],
)
def block_user(user_id: int, db: DbSession, user: CurrentUser) -> Response:
    block_service.block(db, user, user_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete(
    "/{user_id}/block",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Unblock an account",
    dependencies=[RequireHuman],
)
def unblock_user(user_id: int, db: DbSession, user: CurrentUser) -> Response:
    block_service.unblock(db, user, user_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ------------------------------------------------------------ signed-in devices


@router.get("/me/sessions", response_model=list[SessionOut], summary="Browsers currently signed in")
def sessions(db: DbSession, user: CurrentUser, family: SessionFamily) -> list[SessionOut]:
    return [SessionOut(**vars(session)) for session in auth_service.list_sessions(db, user, family)]


@router.delete(
    "/me/sessions/{session_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Sign one browser out",
    dependencies=[RequireHuman],
)
def end_session(session_id: int, db: DbSession, user: CurrentUser) -> Response:
    auth_service.revoke_session(db, user, session_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/me/sessions/revoke-others",
    response_model=MessageOut,
    summary="Sign out everywhere else",
    dependencies=[RequireHuman],
)
def end_other_sessions(db: DbSession, user: CurrentUser, family: SessionFamily) -> MessageOut:
    ended = auth_service.revoke_other_sessions(db, user, family)
    return MessageOut(detail=f"Signed out of {ended} other session(s).")


@router.get(
    "/me/export",
    summary="Download everything this account holds, as JSON",
    dependencies=[RequireHuman, Depends(rate_limit("export", limit=5, window=3600))],
)
def export_account(db: DbSession, user: CurrentUser) -> Response:
    data = user_service.export_account(db, user)
    filename = f"arabdev-{user.username}-{data['exported_at'][:10]}.json"
    return Response(
        json.dumps(data, ensure_ascii=False, indent=2),
        media_type="application/json; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-store",
        },
    )


@router.put("/me/interests", response_model=MeOut, summary="Replace the interests list", dependencies=[RequireHuman])
def update_interests(data: InterestsUpdate, db: DbSession, user: CurrentUser) -> MeOut:
    return presenters.me_out(db, user_service.update_interests(db, user, data.interest_ids))


@router.get("/me/settings", response_model=SettingsOut, summary="Appearance, privacy and notification settings")
def get_settings(db: DbSession, user: CurrentUser) -> SettingsOut:
    return presenters.me_out(db, user).settings


@router.patch(
    "/me/settings", response_model=SettingsOut, summary="Update settings (partial)", dependencies=[RequireHuman]
)
def update_settings(data: SettingsUpdate, db: DbSession, user: CurrentUser) -> SettingsOut:
    return presenters.me_out(db, user_service.update_settings(db, user, data)).settings


@router.post(
    "/me/onboarding/complete",
    response_model=MeOut,
    summary="Mark first-run onboarding as done",
    dependencies=[RequireHuman],
)
def complete_onboarding(db: DbSession, user: CurrentUser) -> MeOut:
    return presenters.me_out(db, user_service.complete_onboarding(db, user))


@router.post(
    "/me/avatar",
    response_model=MeOut,
    summary="Upload a profile picture (JPEG/PNG/WebP/GIF, max 5 MB)",
    dependencies=[RequireHuman, Depends(rate_limit("upload", limit=30, window=600))],
)
async def upload_avatar(db: DbSession, user: CurrentUser, file: UploadFile = File(...)) -> MeOut:
    raw = await media_service.read_upload(file)
    return presenters.me_out(db, user_service.set_avatar(db, user, raw))


@router.delete("/me/avatar", response_model=MeOut, summary="Remove the profile picture", dependencies=[RequireHuman])
def remove_avatar(db: DbSession, user: CurrentUser) -> MeOut:
    return presenters.me_out(db, user_service.remove_avatar(db, user))


@router.post(
    "/me/banner",
    response_model=MeOut,
    summary="Upload a profile banner image (JPEG/PNG/WebP/GIF, max 5 MB)",
    dependencies=[RequireHuman, Depends(rate_limit("upload", limit=20, window=600))],
)
async def upload_banner(db: DbSession, user: CurrentUser, file: UploadFile = File(...)) -> MeOut:
    raw = await media_service.read_upload(file)
    return presenters.me_out(db, user_service.set_banner(db, user, raw))


@router.delete("/me/banner", response_model=MeOut, summary="Remove the profile banner", dependencies=[RequireHuman])
def remove_banner(db: DbSession, user: CurrentUser) -> MeOut:
    return presenters.me_out(db, user_service.remove_banner(db, user))


@router.get("/me/identities", response_model=list[IdentityOut], summary="Connected OAuth sign-in providers")
def list_identities(db: DbSession, user: CurrentUser) -> list[IdentityOut]:
    rows = identity_service.list_identities(db, user)
    return [
        IdentityOut(
            provider=row.provider,  # type: ignore[arg-type]
            provider_username=row.provider_username,
            provider_email=row.provider_email,
            created_at=row.created_at,
            last_verified_at=row.last_verified_at,
        )
        for row in rows
    ]


@router.delete(
    "/me/identities/{provider}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Disconnect a linked OAuth provider (blocked if it is your only sign-in method)",
    dependencies=[RequireHuman],
)
def disconnect_identity(provider: str, db: DbSession, user: CurrentUser) -> Response:
    identity_service.disconnect(db, user, provider)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/me/github/sync",
    summary="Sync public GitHub profile, repositories, and contribution calendar",
    dependencies=[RequireHuman, Depends(rate_limit("github_sync", limit=15, window=600))],
)
def sync_github(db: DbSession, user: CurrentUser) -> dict:
    github_profile_service.sync_profile(db, user)
    return github_profile_service.public_showcase(db, user, include_hidden=True) or {}


@router.patch(
    "/me/github/preferences",
    summary="Update which GitHub repositories and sections appear on your profile",
    dependencies=[RequireHuman],
)
def update_github_preferences(data: GitHubPreferencesIn, db: DbSession, user: CurrentUser) -> dict:
    github_profile_service.update_preferences(
        db,
        user,
        show_on_profile=data.show_on_profile,
        show_contributions=data.show_contributions,
        selected_repos=data.selected_repos,
    )
    return github_profile_service.public_showcase(db, user, include_hidden=True) or {}


@router.get("/skills", response_model=list[str], summary="Curated list of supported developer skill slugs")
def list_skills() -> list[str]:
    return sorted(ALLOWED_SKILLS)


@router.delete(
    "/me",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Permanently delete the account",
    dependencies=[RequireHuman, Depends(rate_limit("password_check", limit=10, window=900))],
)
def delete_account(data: AccountDelete, db: DbSession, user: CurrentUser) -> Response:
    user_service.delete_account(db, user, data.password)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/me/bookmarks", response_model=Page[PostOut], tags=["Interactions"], summary="Saved posts")
def my_bookmarks(
    db: DbSession,
    user: CurrentUser,
    params: Pagination,
    collection_id: Annotated[int | None, Query(ge=0)] = None,
    oldest_first: bool = False,
    with_notes: bool = False,
) -> Page[PostOut]:
    return post_service.bookmarks(db, user, params, collection_id, oldest_first=oldest_first, with_notes=with_notes)


# ------------------------------------------------------------ discovery


@router.get("/recommended", response_model=list[UserCard], summary="Developers to follow, based on interests")
def recommended(db: DbSession, viewer: OptionalUser, limit: Annotated[int, Query(ge=1, le=30)] = 6) -> list[UserCard]:
    return user_service.recommended(db, viewer, limit)


# ------------------------------------------------------------ public profiles


@router.get("/{username}", response_model=ProfileOut, summary="Public profile")
def profile(username: str, db: DbSession, viewer: OptionalUser) -> ProfileOut:
    return user_service.public_profile(db, username, viewer)


@router.get("/{username}/github", summary="Public GitHub showcase and contribution activity")
def user_github(
    username: str,
    db: DbSession,
    viewer: OptionalUser,
    year: Annotated[int | None, Query(ge=2015, le=2035)] = None,
) -> dict | None:
    target = user_service.get_by_username_or_404(db, username)
    is_me = viewer is not None and viewer.id == target.id
    return github_profile_service.public_showcase(db, target, include_hidden=is_me, year=year)


@router.get("/{username}/posts", response_model=Page[PostOut], summary="Posts and reposts by a user")
def user_posts(username: str, db: DbSession, viewer: OptionalUser, params: Pagination) -> Page[PostOut]:
    return post_service.user_activity(db, username, viewer, params)


@router.get("/{username}/replies", response_model=Page[ReplyOut], summary="Comments written by a user")
def user_replies(username: str, db: DbSession, viewer: OptionalUser, params: Pagination) -> Page[ReplyOut]:
    return comment_service.list_replies_by_user(db, username, viewer, params)


@router.get("/{username}/followers", response_model=Page[UserCard], summary="Followers")
def followers(username: str, db: DbSession, viewer: OptionalUser, params: Pagination) -> Page[UserCard]:
    return user_service.followers(db, username, viewer, params)


@router.get("/{username}/following", response_model=Page[UserCard], summary="Accounts this user follows")
def following(username: str, db: DbSession, viewer: OptionalUser, params: Pagination) -> Page[UserCard]:
    return user_service.following(db, username, viewer, params)


@router.post(
    "/{user_id}/follow",
    response_model=FollowState,
    summary="Follow a user",
    dependencies=[RequireHuman, Depends(rate_limit("follow", limit=120, window=3600))],
)
def follow(user_id: int, db: DbSession, user: CurrentUser) -> FollowState:
    return user_service.follow(db, user, user_id)


@router.delete("/{user_id}/follow", response_model=FollowState, summary="Unfollow a user", dependencies=[RequireHuman])
def unfollow(user_id: int, db: DbSession, user: CurrentUser) -> FollowState:
    return user_service.unfollow(db, user, user_id)


@router.get("/{username}/pinned", response_model=list[PostOut], summary="Pinned articles and projects on a profile")
def user_pinned_posts(username: str, db: DbSession, viewer: OptionalUser) -> list[PostOut]:
    from sqlalchemy import select

    from app.models import Post
    from app.repositories import posts as posts_repo
    from app.repositories import users as users_repo

    target = users_repo.get_by_username(db, username)
    if target is None or not target.is_active:
        from app.core.errors import NotFound

        raise NotFound("User not found", "user_not_found")
    ids = list(target.profile.pinned_post_ids or []) if target.profile else []
    if not ids:
        return []
    posts_by_id = {
        p.id: p
        for p in db.scalars(
            select(Post).where(posts_repo.visible(), Post.id.in_(ids), Post.author_id == target.id)
        ).unique()
    }
    ordered = [posts_by_id[pid] for pid in ids if pid in posts_by_id]
    return presenters.post_outs(db, ordered, viewer.id if viewer else None)


from pydantic import BaseModel, Field  # noqa: E402


class AppealIn(BaseModel):
    message: str = Field(min_length=10, max_length=2000)
    post_id: int | None = None


@router.post(
    "/me/appeals",
    summary="Submit an in-app moderation appeal",
    dependencies=[RequireHuman, Depends(rate_limit("appeal", limit=5, window=3600))],
)
def submit_appeal(data: AppealIn, db: DbSession, user: CurrentUser) -> dict:
    from app.services import security_admin_service

    return security_admin_service.create_appeal(db, user, message=data.message, post_id=data.post_id)


@router.get("/me/appeals", summary="View your submitted moderation appeals")
def my_appeals(db: DbSession, user: CurrentUser) -> list[dict]:
    from sqlalchemy import desc, select

    from app.models import ModerationAppeal

    rows = list(
        db.scalars(
            select(ModerationAppeal)
            .where(ModerationAppeal.user_id == user.id)
            .order_by(desc(ModerationAppeal.created_at))
            .limit(20)
        )
    )
    return [
        {
            "id": r.id,
            "post_id": r.post_id,
            "message": r.message,
            "status": r.status,
            "resolution_note": r.resolution_note,
            "created_at": r.created_at.isoformat(),
            "resolved_at": r.resolved_at.isoformat() if r.resolved_at else None,
        }
        for r in rows
    ]

