"""Helpers for recording structured security events and moderation audit logs."""

import hashlib
import logging

from sqlalchemy.orm import Session

from app.models import ModerationAuditLog, SecurityEvent

logger = logging.getLogger("arabdev.security_events")


def hash_ip(ip: str | None) -> str | None:
    if not ip:
        return None
    return hashlib.sha256(ip.strip().encode("utf-8")).hexdigest()[:32]


def record_event(
    db: Session,
    *,
    event_type: str,
    severity: str = "low",
    score: int = 0,
    user_id: int | None = None,
    post_id: int | None = None,
    domain: str | None = None,
    reasons: list[str] | None = None,
    ip: str | None = None,
    commit: bool = False,
) -> SecurityEvent:
    event = SecurityEvent(
        user_id=user_id,
        post_id=post_id,
        event_type=event_type[:40],
        severity=severity[:12],
        score=int(score),
        domain=domain[:255] if domain else None,
        reasons=list(reasons or []),
        ip_hash=hash_ip(ip),
    )
    db.add(event)
    if commit:
        try:
            db.commit()
        except Exception:
            db.rollback()
            logger.debug("Could not persist security event %s", event_type, exc_info=True)
    return event


def record_audit(
    db: Session,
    *,
    moderator_id: int | None,
    action: str,
    target_user_id: int | None = None,
    target_post_id: int | None = None,
    reason: str | None = None,
    metadata: dict | None = None,
) -> ModerationAuditLog:
    entry = ModerationAuditLog(
        moderator_id=moderator_id,
        target_user_id=target_user_id,
        target_post_id=target_post_id,
        action=action[:50],
        reason=reason,
        metadata_json=dict(metadata or {}),
    )
    db.add(entry)
    return entry
