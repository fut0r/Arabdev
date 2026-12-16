"""Transactional messages. Only this renderer produces HTML, including all links."""

from collections.abc import Sequence
from html import escape

from app.core.config import settings

Link = tuple[str, str]  # label, absolute URL
Line = str | Link

_SUPPORT = {
    "ar": "نرد على رسائل الدعم خلال 24 ساعة. قد تستغرق بعض المشكلات التي تتطلب تحقيقًا إضافيًا وقتًا أطول لحلها.",
    "en": "We respond to support emails within 24 hours. Some issues may take longer to investigate and resolve.",
}
_RED = "#c8102e"
_FONT = "Tajawal,'Segoe UI',Tahoma,Arial,sans-serif"


def _anchor(link: Link) -> str:
    label, url = link
    return f'<a href="{escape(url)}" style="color:{_RED};text-decoration:underline">{escape(label)}</a>'


def _button(link: Link) -> str:
    label, url = link
    return (
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="max-width:100%"><tr>'
        f'<td bgcolor="{_RED}" style="border-radius:5px;mso-padding-alt:12px 22px">'
        f'<a href="{escape(url)}" style="display:inline-block;padding:12px 22px;color:#fff;'
        f'font:700 16px/22px {_FONT};text-decoration:none">{escape(label)}</a></td></tr></table>'
    )


def render(
    language: str,
    title: str,
    lines: Sequence[Line],
    *,
    button: Link | None = None,
    code: str | None = None,
) -> tuple[str, str]:
    """Render both MIME alternatives from the same text and links."""
    ar = language == "ar"
    lang, direction, align = ("ar", "rtl", "right") if ar else ("en", "ltr", "left")
    site = settings.frontend_url.rstrip("/")
    support = settings.support_email
    warning = (
        "لن يطلب منك فريق الدعم مشاركة كلمة المرور أو رمز التحقق."
        if ar
        else "ArabDev support will never ask you to share your password or a verification code."
    )
    text = [title]
    blocks = []
    for index, line in enumerate(lines):
        if isinstance(line, str):
            text.append(line)
            content = escape(line)
        else:
            label, url = line
            text.append(f"{label}\n{url}")
            content = _anchor(line)
        blocks.append(f'<p style="margin:0 0 16px;font-size:16px;line-height:1.65">{content}</p>')
        if code and index == 0:
            text.append(code)
            blocks.append(
                '<p dir="ltr" style="margin:0 0 16px;padding:12px 0;background:#f6f6f6;text-align:center;'
                f'font:700 28px/36px Consolas,monospace;letter-spacing:6px">{escape(code)}</p>'
            )
    if button:
        text.append(f"{button[0]}\n{button[1]}")
        blocks.append(_button(button))
    text.extend([warning, _SUPPORT[lang], f"ArabDev · {site} · {support}"])
    footer = _anchor(("ArabDev", site)) + " &nbsp;·&nbsp; " + _anchor((support, f"mailto:{support}"))
    # The fixed wrapper is only for desktop Outlook, which ignores max-width.
    markup = (
        f'<!doctype html><html lang="{lang}" dir="{direction}"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1">'
        '<meta name="color-scheme" content="light only">'
        f'<title>{escape(title)}</title></head><body style="margin:0;padding:0;background:#f6f6f6">'
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">'
        '<tr><td align="center" style="padding:20px 10px">'
        '<!--[if mso]><table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0">'
        "<tr><td><![endif]-->"
        '<table role="presentation" width="100%" bgcolor="#ffffff" cellpadding="0" cellspacing="0" border="0" '
        'style="max-width:560px;table-layout:fixed;border:1px solid #dedede;border-collapse:collapse">'
        f'<tr><td dir="{direction}" align="{align}" style="padding:26px 24px 8px">'
        f'<img src="{escape(site)}/email/logo.png" alt="ArabDev" width="102" height="30" '
        f'style="display:block;border:0;font:24px Anton,Impact,sans-serif;color:{_RED}"></td></tr>'
        f'<tr><td dir="{direction}" align="{align}" style="padding:12px 24px 24px;color:#171717;'
        f'font-family:{_FONT};word-wrap:break-word;overflow-wrap:anywhere">'
        f'<h1 style="margin:0 0 16px;font-size:22px;line-height:1.4">{escape(title)}</h1>'
        f"{''.join(blocks)}</td></tr>"
        f'<tr><td dir="{direction}" align="{align}" style="border-top:1px solid #e5e5e5;padding:18px 24px;'
        f'font:13px/1.65 {_FONT};color:#535353">'
        f'<p style="margin:0 0 8px">{warning}</p><p style="margin:0 0 12px">{_SUPPORT[lang]}</p>'
        f'<p dir="ltr" style="margin:0;text-align:{align};overflow-wrap:anywhere">{footer}</p>'
        "</td></tr></table><!--[if mso]></td></tr></table><![endif]-->"
        "</td></tr></table></body></html>"
    )
    return "\n\n".join(text), markup
