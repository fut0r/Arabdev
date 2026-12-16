"""SMTP delivery and localized transactional messages for ArabDev."""

import logging
import smtplib
import ssl
from collections.abc import Sequence
from dataclasses import dataclass, field
from email.message import EmailMessage
from email.utils import formataddr, formatdate, make_msgid, parseaddr
from typing import TypedDict
from urllib.parse import quote

from app.core.config import settings
from app.core.errors import ServiceUnavailable
from app.services import mail_template
from app.utils.time import utcnow

logger = logging.getLogger("arabdev.email")

Language = str


@dataclass
class OutgoingEmail:
    to: str
    subject: str
    body: str
    html: str | None = None
    sender: str = field(default_factory=lambda: settings.mail_from)
    reply_to: str = field(default_factory=lambda: settings.support_email)


# Inspect recent messages in development and tests without putting them in logs.
outbox: list[OutgoingEmail] = []


class MailNotSent(ServiceUnavailable):
    code = "mail_failed"


def _build(message: OutgoingEmail) -> EmailMessage:
    mail = EmailMessage()
    name, address = parseaddr(message.sender)
    mail["From"] = formataddr((name, address)) if name else address
    mail["To"] = message.to
    mail["Subject"] = message.subject
    mail["Date"] = formatdate(usegmt=True)
    mail["Message-ID"] = make_msgid(domain=address.rpartition("@")[2] or "localhost")
    mail["Reply-To"] = message.reply_to
    mail["Auto-Submitted"] = "auto-generated"
    mail.set_content(message.body)
    if message.html:
        mail.add_alternative(message.html, subtype="html")
    return mail


def _deliver(message: OutgoingEmail) -> None:
    if settings.environment == "production" and not (settings.smtp_ssl or settings.smtp_starttls):
        raise smtplib.SMTPNotSupportedError("SMTP delivery requires TLS in production")
    host, port = settings.smtp_host or "", settings.smtp_port
    context = ssl.create_default_context()
    if settings.smtp_ssl:
        server: smtplib.SMTP = smtplib.SMTP_SSL(host, port, timeout=settings.smtp_timeout_seconds, context=context)
    else:
        server = smtplib.SMTP(host, port, timeout=settings.smtp_timeout_seconds)
    with server:
        server.ehlo()
        if settings.smtp_starttls and not settings.smtp_ssl:
            server.starttls(context=context)
            server.ehlo()
        if settings.smtp_username:
            server.login(settings.smtp_username, settings.smtp_password or "")
        server.send_message(_build(message))


def send(message: OutgoingEmail, *, required: bool = False) -> bool:
    """Return SMTP acceptance. Verification flows surface delivery failures to the caller."""
    if settings.environment != "production":
        outbox.append(message)
        del outbox[:-50]
    if not settings.smtp_configured:
        logger.warning("Email delivery skipped because SMTP is not configured")
        if required and settings.environment == "production":
            raise MailNotSent("We can't send email right now. Please try again later.", "mail_unavailable")
        return False
    try:
        _deliver(message)
    except (smtplib.SMTPException, OSError, ValueError) as exc:
        logger.error("Email delivery failed (%s)", type(exc).__name__)
        if required:
            raise MailNotSent("We couldn't send that email. Please try again in a moment.", "mail_failed") from None
        return False
    logger.info("Email sent")
    return True


def _send_notice(
    to: str,
    language: Language,
    subject: str,
    title: str,
    lines: Sequence[mail_template.Line],
    button: mail_template.Link | None = None,
    *,
    code: str | None = None,
    required: bool = False,
) -> bool:
    body, markup = mail_template.render(language, title, lines, button=button, code=code)
    return send(OutgoingEmail(to=to, subject=subject, body=body, html=markup), required=required)


def send_welcome(email: str, name: str, language: Language) -> None:
    """Called only after committing a newly created account, never on sign-in."""
    if language == "ar":
        subject = "شكرًا لانضمامك إلى ArabDev"
        greeting = f"مرحبًا {name}،"
        lines = [
            "شكرًا لانضمامك إلى ArabDev.",
            "يمكنك نشر مقالاتك التقنية، ومتابعة المطورين، والمشاركة في النقاشات بالعربية أو الإنجليزية.",
            f"إذا احتجت إلى مساعدة بشأن حسابك، راسلنا على {settings.support_email}.",
            "فريق ArabDev",
        ]
        action = "افتح ArabDev"
    else:
        subject = "Thank you for signing up for ArabDev"
        greeting = f"Hi {name},"
        lines = [
            "Thanks for signing up for ArabDev.",
            "You can now publish technical articles, follow other developers, and join discussions in Arabic or English.",
            f"If you need help with your account, contact us at {settings.support_email}.",
            "The ArabDev Team",
        ]
        action = "Open ArabDev"
    _send_notice(email, language, subject, greeting, lines, (action, settings.frontend_url.rstrip("/") + "/"))


def send_digest(email: str, language: Language, articles: list[mail_template.Link], unsubscribe_url: str) -> bool:
    ar = language == "ar"
    title = "قراءتك الأسبوعية من ArabDev" if ar else "Your weekly ArabDev reading list"
    unsubscribe = "إلغاء الاشتراك في الملخص الأسبوعي" if ar else "Unsubscribe from the weekly digest"
    explore = "تصفّح المنشورات" if ar else "Explore more posts"
    return _send_notice(
        email,
        language,
        title,
        title,
        [*articles, (unsubscribe, unsubscribe_url)],
        (explore, settings.frontend_url.rstrip("/") + "/explore"),
    )


# --------------------------------------------------------------------------- six-digit codes


class CodeCopy(TypedDict):
    subject: str
    title: str
    lines: list[str]


_CODE_COPY: dict[str, dict[Language, CodeCopy]] = {
    "register": {
        "ar": {
            "subject": "رمز تأكيد حسابك في ArabDev",
            "title": "أكّد بريدك الإلكتروني",
            "lines": [
                "أدخل الرمز التالي في ArabDev لإكمال إنشاء حسابك.",
                "الرمز صالح لمدة {minutes} دقائق ويُستخدم مرة واحدة.",
                "إن لم تكن أنت من طلب إنشاء الحساب، تجاهل هذه الرسالة ولن يُنشأ أي حساب.",
            ],
        },
        "en": {
            "subject": "Your ArabDev sign-up code",
            "title": "Confirm your email address",
            "lines": [
                "Enter this code on ArabDev to finish creating your account.",
                "The code is valid for {minutes} minutes and can be used once.",
                "If you didn't ask to create an account, ignore this email and no account will be created.",
            ],
        },
    },
    "login": {
        "ar": {
            "subject": "رمز تسجيل الدخول إلى ArabDev",
            "title": "رمز تسجيل الدخول",
            "lines": [
                "أدخل هذا الرمز لإكمال تسجيل الدخول إلى حسابك.",
                "الرمز صالح لمدة {minutes} دقائق ويُستخدم مرة واحدة.",
                "إذا لم تحاول تسجيل الدخول، غيّر كلمة المرور وراجع جلساتك النشطة.",
            ],
        },
        "en": {
            "subject": "Your ArabDev sign-in code",
            "title": "Sign-in code",
            "lines": [
                "Use this code to finish signing in to your account.",
                "The code is valid for {minutes} minutes and can be used once.",
                "If you did not try to sign in, change your password and review your active sessions.",
            ],
        },
    },
    "email_change": {
        "ar": {
            "subject": "رمز تغيير بريدك في ArabDev",
            "title": "أكّد بريدك الجديد",
            "lines": [
                "أدخل هذا الرمز لتأكيد عنوان بريدك الجديد في ArabDev.",
                "الرمز صالح لمدة {minutes} دقائق ويُستخدم مرة واحدة.",
                "لن يتغيّر بريد الحساب قبل إدخال الرمز.",
            ],
        },
        "en": {
            "subject": "Your ArabDev email change code",
            "title": "Confirm your new email address",
            "lines": [
                "Enter this code to confirm your new email address on ArabDev.",
                "The code is valid for {minutes} minutes and can be used once.",
                "The account's email will not change until the code is entered.",
            ],
        },
    },
    "password_change": {
        "ar": {
            "subject": "رمز تغيير كلمة المرور في ArabDev",
            "title": "أكّد تغيير كلمة المرور",
            "lines": [
                "أدخل هذا الرمز لتأكيد تغيير كلمة المرور.",
                "الرمز صالح لمدة {minutes} دقائق ويُستخدم مرة واحدة.",
                "إن لم تطلب ذلك، تجاهل الرسالة ولن تتغيّر كلمة المرور.",
            ],
        },
        "en": {
            "subject": "Your ArabDev password change code",
            "title": "Confirm your new password",
            "lines": [
                "Enter this code to confirm your password change.",
                "The code is valid for {minutes} minutes and can be used once.",
                "If this wasn't you, ignore this email and your password stays as it is.",
            ],
        },
    },
}


def send_verification_code(email: str, code: str, purpose: str, language: Language = "ar") -> None:
    copy = _CODE_COPY[purpose].get(language) or _CODE_COPY[purpose]["en"]
    minutes = settings.verification_code_ttl_minutes
    lines = [line.format(minutes=minutes) for line in copy["lines"]]
    _send_notice(email, language, copy["subject"], copy["title"], lines, code=code, required=True)


# --------------------------------------------------------------------------- notices


def send_password_reset(email: str, token: str, language: Language = "ar") -> None:
    link = f"{settings.frontend_url.rstrip('/')}/reset-password?token={quote(token, safe='')}"
    minutes = settings.password_reset_expire_minutes
    if language == "ar":
        subject = "إعادة تعيين كلمة مرور ArabDev"
        title = "إعادة تعيين كلمة المرور"
        lines = [
            "تلقّينا طلبًا لإعادة تعيين كلمة مرور حسابك في ArabDev.",
            f"اختر كلمة مرور جديدة خلال {minutes} دقيقة. يمكنك استخدام الرابط مرة واحدة.",
            "إذا لم تطلب ذلك، تجاهل الرسالة. لن تتغيّر كلمة مرورك.",
        ]
        action = "اختر كلمة مرور جديدة"
    else:
        subject = "Reset your ArabDev password"
        title = "Reset your password"
        lines = [
            "We received a request to reset the password for your ArabDev account.",
            f"Choose a new password within {minutes} minutes. The link works once.",
            "If you didn't request this, ignore this email. Your password will stay the same.",
        ]
        action = "Choose a new password"
    _send_notice(email, language, subject, title, lines, (action, link))


_ALERT_COPY: dict[str, dict[Language, dict[str, str]]] = {
    "password_changed": {
        "ar": {
            "subject": "تم تغيير كلمة مرور حسابك",
            "title": "تم تغيير كلمة المرور",
            "line": "غُيّرت كلمة مرور حسابك للتو، وأُنهيت كل الجلسات الأخرى.",
        },
        "en": {
            "subject": "Your ArabDev password was changed",
            "title": "Password changed",
            "line": "The password on your account was just changed, and every other session was signed out.",
        },
    },
    "email_changed": {
        "ar": {
            "subject": "تم تغيير بريد حسابك",
            "title": "تم تغيير البريد الإلكتروني",
            "line": "تغيّر عنوان البريد المرتبط بحسابك في ArabDev. استخدم العنوان الجديد لتسجيل الدخول.",
        },
        "en": {
            "subject": "Your ArabDev email was changed",
            "title": "Email address changed",
            "line": "The email address on your ArabDev account changed. Use the new address to sign in.",
        },
    },
    "two_factor_enabled": {
        "ar": {
            "subject": "فُعّل التحقق بخطوتين في حسابك",
            "title": "التحقق بخطوتين مفعّل",
            "line": "ستحتاج إلى رمز من تطبيق المصادقة عند تسجيل الدخول. احفظ رموز الاسترداد في مكان آمن.",
        },
        "en": {
            "subject": "Two-step sign-in is on for your ArabDev account",
            "title": "Two-step sign-in is on",
            "line": "Signing in to your account now asks for a code from your authenticator app. Keep your recovery codes somewhere safe.",
        },
    },
    "two_factor_disabled": {
        "ar": {
            "subject": "أُوقف التحقق بخطوتين في حسابك",
            "title": "التحقق بخطوتين متوقف",
            "line": "يمكنك الآن تسجيل الدخول دون تطبيق المصادقة. أُلغيت رموز الاسترداد السابقة.",
        },
        "en": {
            "subject": "Two-step sign-in is off for your ArabDev account",
            "title": "Two-step sign-in is off",
            "line": "Signing in no longer asks for a code from your authenticator app, and your recovery codes no longer work.",
        },
    },
    "recovery_code_used": {
        "ar": {
            "subject": "استُخدم رمز استرداد لتسجيل الدخول",
            "title": "استُخدم رمز استرداد",
            "line": "سُجّل الدخول إلى حسابك للتو برمز استرداد. بقي لديك {detail} من الرموز.",
        },
        "en": {
            "subject": "A recovery code was used on your ArabDev account",
            "title": "Recovery code used",
            "line": "Someone just signed in to your account with a recovery code. You have {detail} left.",
        },
    },
    "recovery_codes_regenerated": {
        "ar": {
            "subject": "رموز استرداد جديدة لحسابك",
            "title": "رموز استرداد جديدة",
            "line": "أُنشئت رموز استرداد جديدة لحسابك، ولم تعد الرموز القديمة تعمل.",
        },
        "en": {
            "subject": "New recovery codes for your ArabDev account",
            "title": "New recovery codes",
            "line": "New recovery codes were made for your account, and the old ones no longer work.",
        },
    },
    "suspicious_sign_in": {
        "ar": {
            "subject": "راجع نشاط حسابك في ArabDev",
            "title": "أُغلقت جلسة غير معتادة",
            "line": "تلقّينا محاولة لإعادة استخدام جلسة قديمة، فأنهينا الجلسة المرتبطة بها. راجع أجهزتك المتصلة.",
        },
        "en": {
            "subject": "Review your ArabDev account activity",
            "title": "We ended an unusual session",
            "line": "An old session was used again. We signed out the affected session. Please review your devices.",
        },
    },
    "new_sign_in": {
        "ar": {
            "subject": "تسجيل دخول جديد إلى حسابك",
            "title": "تسجيل دخول جديد",
            "line": "سُجّل دخول إلى حسابك للتو.",
        },
        "en": {
            "subject": "New sign-in to your ArabDev account",
            "title": "New sign-in",
            "line": "There was a new sign-in to your ArabDev account.",
        },
    },
}


def send_security_alert(email: str, kind: str, language: Language = "ar", detail: str | None = None) -> None:
    """Tell someone their account changed. Best effort: never blocks the change itself."""
    copy = _ALERT_COPY[kind].get(language) or _ALERT_COPY[kind]["en"]
    closing = (
        f"إذا لم تتعرّف على هذا النشاط، راسلنا فورًا على {settings.support_email}."
        if language == "ar"
        else f"If you did not make this change or sign in, contact {settings.support_email} immediately."
    )
    lines = [copy["line"].format(detail=detail or "")]
    if kind == "new_sign_in":
        # Avoid forwarding raw request headers or IP addresses in email.
        lines.append(utcnow().strftime("%Y-%m-%d %H:%M UTC"))
        if detail == "GitHub linked":
            lines.append("رُبط حساب GitHub." if language == "ar" else "GitHub account linked.")
        elif detail == "GitHub":
            lines.append("GitHub")
    lines.append(closing)
    action = "راجع إعدادات الأمان" if language == "ar" else "Review security settings"
    _send_notice(
        email,
        language,
        copy["subject"],
        copy["title"],
        lines,
        (action, settings.frontend_url.rstrip("/") + "/settings/security"),
    )


# --------------------------------------------------------------------------- reports

REASON_LABELS: dict[str, dict[Language, str]] = {
    "spam": {"en": "Spam or advertising", "ar": "رسائل مزعجة أو إعلان"},
    "harassment": {"en": "Harassment or bullying", "ar": "تحرّش أو تنمّر"},
    "hate": {"en": "Hate speech", "ar": "خطاب كراهية"},
    "sexual": {"en": "Sexual content", "ar": "محتوى جنسي"},
    "violence": {"en": "Violence or threats", "ar": "عنف أو تهديد"},
    "misinformation": {"en": "False or misleading information", "ar": "معلومات كاذبة أو مضللة"},
    "personal_info": {"en": "Someone's private information", "ar": "معلومات شخصية لأحد الأشخاص"},
    "copyright": {"en": "Copyright infringement", "ar": "انتهاك حقوق النشر"},
    "other": {"en": "Something else", "ar": "سبب آخر"},
}


def reason_label(reason: str, language: Language) -> str:
    labels = REASON_LABELS.get(reason, REASON_LABELS["other"])
    return labels.get(language) or labels["en"]


def _quoted(text: str | None, fallback: str) -> str:
    return f"«{text}»" if text else fallback


def _guidelines_url(language: Language) -> str:
    return f"https://wiki.arabdev.site/{'ar' if language == 'ar' else 'en'}/#community-guidelines"


def send_report_received(to: str, language: Language, post_title: str | None, reason: str, *, hidden: bool) -> None:
    """Tells an author their post was reported. Never says who reported it."""
    ar = language == "ar"
    name = _quoted(post_title, "منشورك" if ar else "your post")
    label = reason_label(reason, language)
    if ar:
        title = "أُبلغ عن أحد منشوراتك"
        lines = [
            f"تلقّينا بلاغًا عن {name} بسبب {label}.",
            "سيراجع فريق ArabDev المنشور ويخبرك بالنتيجة بالبريد. لا تحتاج إلى فعل أي شيء الآن.",
            "نحجب عنك هوية المبلّغ، ونبلغه بنتيجة المراجعة فقط.",
        ]
        if hidden:
            lines.insert(
                1, "وصلت بلاغات كافية لإخفاء المنشور مؤقتًا عن الآخرين حتى تنتهي المراجعة، وما زلت تستطيع رؤيته."
            )
        subject = "أُبلغ عن أحد منشوراتك في ArabDev"
        button = ("اقرأ إرشادات المجتمع", _guidelines_url(language))
    else:
        title = "One of your posts was reported"
        lines = [
            f"A member reported {name}. The reason given was “{label}”.",
            "The ArabDev team will review it and email you the outcome. You don't need to do anything now.",
            "The moderation team keeps the reporter’s identity private and shares only the outcome with them.",
        ]
        if hidden:
            lines.insert(
                1,
                "Enough reports have come in that the post is hidden from others until the review is done. You can still see it.",
            )
        subject = "One of your ArabDev posts was reported"
        button = ("Read the community guidelines", _guidelines_url(language))
    _send_notice(to, language, subject, title, lines, button)


def send_post_hidden(to: str, language: Language, post_title: str | None) -> None:
    """Sent when a post that was already reported crosses the hiding threshold."""
    ar = language == "ar"
    name = _quoted(post_title, "منشورك" if ar else "your post")
    if ar:
        title = "أُخفي منشورك مؤقتًا"
        lines = [
            f"وصلت عدة بلاغات عن {name}، فأُخفي عن الآخرين حتى يراجعه فريق ArabDev. ما زلت تستطيع رؤيته.",
            "سنخبرك بالقرار بالبريد، وإن لم نجد فيه مخالفة يعود ظاهرًا للجميع.",
        ]
        subject = "أُخفي أحد منشوراتك مؤقتًا في ArabDev"
    else:
        title = "Your post is hidden for now"
        lines = [
            f"Several people reported {name}, so it is hidden from others until the ArabDev team reviews it. You can still see it.",
            "We'll email you the decision. If nothing is wrong with it, everyone will see it again.",
        ]
        subject = "One of your ArabDev posts is hidden for now"
    action = "إرشادات المجتمع" if ar else "Community guidelines"
    _send_notice(to, language, subject, title, lines, (action, _guidelines_url(language)))


def send_report_to_moderators(
    *,
    report_id: int,
    post_id: int,
    post_title: str | None,
    post_excerpt: str,
    reason: str,
    details: str | None,
    reporter: str,
    author: str,
    open_reports: int,
    hidden: bool,
) -> None:
    """The moderators' copy of a new report, in both languages, with a link to decide."""
    to = settings.moderation_email or settings.support_email
    review = f"{settings.frontend_url.rstrip('/')}/admin/reports?report={report_id}"
    status_en = "hidden until reviewed" if hidden else "still visible"
    status_ar = "مخفي حتى المراجعة" if hidden else "ما زال ظاهرًا"
    post_url = f"{settings.frontend_url.rstrip('/')}/posts/{post_id}"
    lines = [
        f"Reason / السبب: {reason_label(reason, 'en')} — {reason_label(reason, 'ar')}",
        f"Details / التفاصيل: {_quoted(details, '—')}",
        f"Post / المنشور: {_quoted(post_title, '(untitled / بلا عنوان)')} — {post_excerpt}",
        f"Author / الكاتب: @{author} · Reported by / المبلِّغ: @{reporter}",
        f"Open reports on this post / البلاغات المفتوحة: {open_reports} ({status_en} / {status_ar})",
        ("View post / عرض المنشور", post_url),
    ]
    _send_notice(
        to,
        "en",
        f"[Report #{report_id}] {reason_label(reason, 'en')}",
        "New report / بلاغ جديد",
        lines,
        ("Review the report / راجع البلاغ", review),
    )


def send_decision_to_author(
    to: str,
    language: Language,
    post_title: str | None,
    *,
    removed: bool,
    restricted_until: str | None,
    suspended: bool,
    note: str | None,
) -> None:
    ar = language == "ar"
    name = _quoted(post_title, "منشورك" if ar else "your post")
    acted = removed or bool(restricted_until) or suspended
    lines: list[str] = []
    if ar:
        if not acted:
            title = "راجعنا البلاغ عن منشورك"
            lines.append(
                f"راجع فريق ArabDev {name} ولم يجد فيه ما يخالف إرشادات المجتمع، فلن يتغيّر شيء. وإن كان مخفيًا فقد عاد ظاهرًا للجميع."
            )
        else:
            title = "قرار الفريق بشأن منشورك"
            if removed:
                lines.append(f"بعد المراجعة حذف فريق ArabDev {name} لأنه يخالف إرشادات المجتمع.")
            if restricted_until:
                lines.append(
                    f"لن يتمكن حسابك من النشر أو التعليق أو إعادة النشر حتى {restricted_until}. وما زلت تستطيع القراءة وتسجيل الدخول."
                )
            if suspended:
                lines.append("أُوقف حسابك، فلم يعد بإمكانك تسجيل الدخول، ولم تعد منشوراتك ظاهرة.")
        if note:
            lines.append(f"ملاحظة الفريق: {note}")
        lines.append(f"إن رأيت أن القرار خاطئ فراسلنا على {settings.support_email} وسنراجعه مجددًا.")
        subject = "نتيجة مراجعة البلاغ في ArabDev"
        button = ("إرشادات المجتمع", _guidelines_url(language))
    else:
        if not acted:
            title = "We reviewed the report about your post"
            lines.append(
                f"The ArabDev team reviewed {name} and found nothing against the community guidelines, so nothing changes. If it was hidden, everyone can see it again."
            )
        else:
            title = "The team's decision about your post"
            if removed:
                lines.append(
                    f"After review, the ArabDev team removed {name} because it breaks the community guidelines."
                )
            if restricted_until:
                lines.append(
                    f"Your account can't post, comment or repost until {restricted_until}. You can still read and sign in."
                )
            if suspended:
                lines.append("Your account has been suspended. You can no longer sign in, and your posts are hidden.")
        if note:
            lines.append(f"Note from the team: {note}")
        lines.append(f"If you think this is a mistake, write to {settings.support_email} and we will look at it again.")
        subject = "The outcome of the report on ArabDev"
        button = ("Community guidelines", _guidelines_url(language))
    _send_notice(to, language, subject, title, lines, button)


def send_decision_to_reporter(to: str, language: Language, post_title: str | None, *, action_taken: bool) -> None:
    ar = language == "ar"
    name = _quoted(post_title, "المنشور الذي أبلغت عنه" if ar else "the post you reported")
    if ar:
        title = "شكرًا على بلاغك"
        outcome = (
            "واتخذ إجراءً بحق المنشور أو كاتبه وفق إرشادات المجتمع."
            if action_taken
            else "ولم يجد فيه ما يخالف إرشادات المجتمع، فبقي كما هو."
        )
        lines = [f"راجع فريق ArabDev {name} {outcome}", "لم نخبر الكاتب بهويتك، وبلاغاتك تساعد في إبقاء المجتمع آمنًا."]
        subject = "راجعنا بلاغك في ArabDev"
    else:
        title = "Thanks for your report"
        outcome = (
            "and took action on the post or its author under the community guidelines."
            if action_taken
            else "and found nothing against the community guidelines, so it stays up."
        )
        lines = [
            f"The ArabDev team reviewed {name} {outcome}",
            "The author was not told who you are. Reports like yours keep the community safe.",
        ]
        subject = "We reviewed your report on ArabDev"
    action = "إرشادات المجتمع" if ar else "Community guidelines"
    _send_notice(to, language, subject, title, lines, (action, _guidelines_url(language)))
