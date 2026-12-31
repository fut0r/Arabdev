from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, Query, Response, status

from app.core.deps import CurrentUser, DbSession, OptionalUser
from app.core.rate_limit import rate_limit
from app.schemas.comment import CommentCreate, CommentOut
from app.schemas.common import Page
from app.schemas.post import PostCounters, PostCreate, PostOut, PostUpdate
from app.services import comment_service, indexnow, interaction_service, post_service, turnstile_service
from app.services.human_check import RequireHuman
from app.services.post_service import FeedTab
from app.utils.pagination import PageParams, page_params

router = APIRouter(prefix="/posts", tags=["Posts"])
interactions = APIRouter(prefix="/posts", tags=["Interactions"])
comments = APIRouter(tags=["Comments"])

Pagination = Annotated[PageParams, Depends(page_params)]


@router.get(
    "",
    response_model=Page[PostOut],
    summary="Home feed (20 posts per page, paginated on the server)",
    description=(
        "tab=for_you ranks recent posts from people you follow and on your interests first; "
        "tab=following shows posts and reposts from people you follow; tab=latest is everything, newest first. "
        "Pass tag=<slug> to list a tag's posts instead. Anonymous visitors always get latest."
    ),
)
def list_posts(
    db: DbSession,
    viewer: OptionalUser,
    params: Pagination,
    tab: FeedTab = "for_you",
    tag: Annotated[str | None, Query(max_length=40)] = None,
) -> Page[PostOut]:
    return post_service.feed(db, viewer, tab, params, tag=tag.lower() if tag else None)


@router.get("/trending", response_model=Page[PostOut], summary="Most discussed posts of the week")
def trending(
    db: DbSession, viewer: OptionalUser, params: Pagination, days: Annotated[int, Query(ge=1, le=90)] = 7
) -> Page[PostOut]:
    return post_service.trending(db, viewer, params, days)


@router.get("/{post_id}", response_model=PostOut, summary="A single post")
def get_post(post_id: str, db: DbSession, viewer: OptionalUser) -> PostOut:
    return post_service.get_post(db, post_id, viewer)


@router.post(
    "",
    response_model=PostOut,
    status_code=status.HTTP_201_CREATED,
    summary="Publish a post",
    dependencies=[
        Depends(rate_limit("post_create", limit=30, window=3600)),
        Depends(turnstile_service.guard("publish_post")),
    ],
)
def create_post(data: PostCreate, db: DbSession, user: CurrentUser, background: BackgroundTasks) -> PostOut:
    post = post_service.create_post(db, user, data)
    # After the response: search engines hear about the post without the author waiting.
    if not post.under_review:
        background.add_task(
            indexnow.submit, indexnow.post_paths(post.public_id or post.id, user, db, (t.slug for t in post.tags))
        )
    return post


@router.put("/{post_id}", response_model=PostOut, summary="Edit your post", dependencies=[RequireHuman])
def update_post(
    post_id: str, data: PostUpdate, db: DbSession, user: CurrentUser, background: BackgroundTasks
) -> PostOut:
    post = post_service.update_post(db, user, post_id, data)
    if not post.under_review:
        background.add_task(
            indexnow.submit, indexnow.post_paths(post.public_id or post.id, user, db, (t.slug for t in post.tags))
        )
    return post


@router.delete(
    "/{post_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Delete your post", dependencies=[RequireHuman]
)
def delete_post(post_id: str, db: DbSession, user: CurrentUser, background: BackgroundTasks) -> Response:
    post_service.delete_post(db, user, post_id)
    # The address now answers 404, which is how the engines learn to drop it.
    background.add_task(indexnow.submit, indexnow.post_paths(post_id, user, db))
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ------------------------------------------------------------ interactions

_interaction_limit = [Depends(rate_limit("interaction", limit=300, window=3600))]


@interactions.post("/{post_id}/like", response_model=PostCounters, dependencies=[RequireHuman, *_interaction_limit])
def like(post_id: int, db: DbSession, user: CurrentUser) -> PostCounters:
    return interaction_service.like(db, user, post_id)


@interactions.delete("/{post_id}/like", response_model=PostCounters, dependencies=[RequireHuman])
def unlike(post_id: int, db: DbSession, user: CurrentUser) -> PostCounters:
    return interaction_service.unlike(db, user, post_id)


@interactions.post("/{post_id}/bookmark", response_model=PostCounters, dependencies=[RequireHuman, *_interaction_limit])
def bookmark(post_id: int, db: DbSession, user: CurrentUser) -> PostCounters:
    return interaction_service.bookmark(db, user, post_id)


@interactions.delete("/{post_id}/bookmark", response_model=PostCounters, dependencies=[RequireHuman])
def unbookmark(post_id: int, db: DbSession, user: CurrentUser) -> PostCounters:
    return interaction_service.unbookmark(db, user, post_id)


@interactions.post("/{post_id}/repost", response_model=PostCounters, dependencies=[RequireHuman, *_interaction_limit])
def repost(post_id: int, db: DbSession, user: CurrentUser) -> PostCounters:
    return interaction_service.repost(db, user, post_id)


@interactions.delete("/{post_id}/repost", response_model=PostCounters, dependencies=[RequireHuman])
def unrepost(post_id: int, db: DbSession, user: CurrentUser) -> PostCounters:
    return interaction_service.unrepost(db, user, post_id)


# ------------------------------------------------------------ comments


@comments.get("/posts/{post_id}/comments", response_model=Page[CommentOut], summary="Comments on a post, oldest first")
def list_comments(post_id: str, db: DbSession, viewer: OptionalUser, params: Pagination) -> Page[CommentOut]:
    return comment_service.list_for_post(db, post_id, viewer, params)


@comments.post(
    "/posts/{post_id}/comments",
    response_model=CommentOut,
    status_code=status.HTTP_201_CREATED,
    summary="Comment on a post",
    dependencies=[
        Depends(rate_limit("comment", limit=60, window=600)),
        Depends(turnstile_service.guard("comment")),
    ],
)
def create_comment(post_id: str, data: CommentCreate, db: DbSession, user: CurrentUser) -> CommentOut:
    return comment_service.create(db, user, post_id, data)


@comments.delete(
    "/comments/{comment_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a comment (its author or the post's author)",
    dependencies=[RequireHuman],
)
def delete_comment(comment_id: int, db: DbSession, user: CurrentUser) -> Response:
    comment_service.delete(db, user, comment_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
