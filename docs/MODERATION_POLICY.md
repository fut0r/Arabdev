# ArabDev 2.0 — Community Moderation Policy

ArabDev is an Arabic-first developer community focused on useful technical knowledge, open-source work, and respectful peer learning.

## Allowed Content
- Original technical articles, guides, and tutorials (Arabic, English, or bilingual).
- Open-source project showcases with clear descriptions and source/demo links.
- Developer portfolios, engineering post-mortems, and architecture notes.
- Properly disclosed affiliate links or reasonable self-promotion attached to genuinely helpful technical content.
- AI-assisted writing **is allowed** when it is accurate, reviewed, original, and useful to developers.

## Restricted Content
- Repetitive advertising or promotional spam across multiple posts.
- SEO-only articles designed purely to funnel traffic or drop backlinks.
- Mass-produced low-value content lacking technical substance.
- Undisclosed or misleading affiliate/referral campaigns.
- Automated account spam or deceptive display-name badge spoofing (e.g., enclosing Unicode symbols).
- Phishing, malware distribution, or suspicious direct-IP/executable links.
- Impersonation or abuse/harassment.

## Enforcement Workflow
1. **Automated triage (non-destructive)**: `spam_guard` scores link density, repeated external domains, risky URLs, tracking parameters, and content similarity. Suspicious posts are **quarantined** (`hidden_at`) for human review rather than silently deleting legitimate member work or permanently banning accounts.
2. **Community reporting**: Members can report spam, promotional abuse, suspicious links, duplicate content, or harassment.
3. **Human moderation (`Admin → Security & Abuse`)**: Moderators inspect the account's trust tier, registration date, email verification status, recent posting activity, repeated external domains, open reports, and security event timeline.
4. **Graduated actions**:
   - Mark as legitimate / restore post or account
   - Issue warning
   - Temporarily restrict publishing (e.g., 7 days)
   - Temporarily suspend account (revokes active sessions)
   - Permanently suspend account (manual confirmation required)
   - Remove specific violating post
5. **Audit trail**: Every administrative action is recorded in `moderation_audit_logs` with moderator ID, target, action, reason, and timestamp.
6. **Appeals**: Members who believe a quarantine or restriction was a false positive can contact ArabDev moderators via `/contact`.

## Existing Content Policy
Existing suspicious posts flagged during the ArabDev 2.0 audit are **not** auto-deleted by migration or scripts. Moderators should review them individually in the Security & Abuse queue so legitimate contributions are never lost.
