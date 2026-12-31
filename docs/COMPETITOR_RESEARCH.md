# ArabDev 2.0 — Competitor & Product Research Notes

Concise product patterns extracted from leading Arabic and international developer communities to guide ArabDev 2.0 **without** copying any platform's visual design.

| Platform | Key Strengths Observed | Pattern Adopted / Planned for ArabDev |
|---|---|---|
| **DEV Community** (`dev.to`) | Tag-driven discovery, clear feed tabs (`Relevant`/`Latest`/`Top`), strong programming tutorials & `#help` Q&A, visible moderation safety & Code of Conduct, reading lists/bookmarks. | Explicit kind filters (`article`, `question`, `project`, `note`), transparent moderation policy (`MODERATION_POLICY.md`), reading collections with private notes, safe pinned/featured content. |
| **Hashnode** (`hashnode.com`) | Clean long-form article reading experience, table of contents, series grouping, canonical URLs, low-noise author identity. | `ArticleReader` with RTL-aware TOC and BiDi isolation, series support, random canonical public IDs (`posts/{public_id}`), uncluttered reading width toggle. |
| **GitHub** (`github.com`) | Developer identity anchored by real code activity: pinned repositories, language breakdown, contribution graph, clear read-only permission scopes. | Decoupled GitHub showcase (`read:user` only), GraphQL `contributionCalendar` with year selector, GraphQL `pinnedItems` + manual repo picker, encrypted backend tokens, Redis caching. |
| **Discourse** (`discourse.org`) | Graduated **trust levels** to reduce spam without hurting legitimate newcomers; transparent moderation & flag queues. | Multi-signal account trust tiers (`new`, `regular`, `trusted`), permanent sliding-window rate limits per tier, in-app moderation appeals, audited admin Security & Abuse Center. |
| **Stack Overflow** (`stackoverflow.com`) | Structured Q&A with accepted answers, searchable technical tags, reputation signals rooted in accepted contributions. | `question` kind with accepted answer marking, normalized PostgreSQL `to_tsvector` ranking boost + Arabic normalization, trust scoring weighted toward clean contributions. |
| **حسوب I/O** (`io.hsoub.com`) | Arabic-first community discussions, clear topic communities, familiar RTL reading rhythm for Arabic developers. | Arabic-first RTL layout as default, bilingual Arabic/English support with per-paragraph BiDi handling, clean community reporting. |
| **أكاديمية حسوب** (`academy.hsoub.com`) | High-signal long-form Arabic tutorials and structured learning paths. | Multi-part series support and rich TipTap code-block highlighting with copy buttons. |
| **عرب هاردوير** (`arabhardware.net`) | Recognizable regional tech brand identity and accessible discovery across hardware/software topics. | Preserving ArabDev's distinct identity, Font Awesome 4.7 + Bootstrap 3 icons, fast mobile layout, and Arabic-first copy. |

## Core Product Decisions
1. **Quality over vanity gamification**: Trust levels (`new`, `regular`, `trusted`) govern anti-abuse friction, not spammy badge hunting.
2. **Real developer signal**: GitHub showcases pull genuine GraphQL contribution and pinned-repository data (cached in Redis) instead of fabricated charts.
3. **Human-first moderation**: Algorithmic spam scoring quarantines suspicious posts and surfaces explainable signals + appeals to human moderators; it never silently deletes community work.
4. **Own identity**: Retained ArabDev's existing crimson accent, typography (Alexandria/Tajawal), Font Awesome 4.7, Bootstrap 3 Glyphicons, and SVG assets.
