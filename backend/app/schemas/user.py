from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, EmailStr, Field, StringConstraints, field_validator
from pydantic_core import PydanticCustomError

from app.schemas.common import ORMModel
from app.schemas.verification import ChallengeOut
from app.utils.validators import (
    clean_optional_text,
    normalize_http_url,
    normalize_username,
    validate_password_strength,
)

DisplayName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50)]

# Reject deceptive verification-badge glyphs (e.g. combining enclosing circle U+20DD or checkmarks).
_DECEPTIVE_BADGE_CHARS = frozenset({"\u20dd", "\u20de", "\u2713", "\u2714", "\u2611", "\u2705"})

BannerPreset = Literal["crimson", "slate", "midnight", "grid", "dots", "sunset"]
Availability = Literal["open_to_work", "freelance", "open_source", "mentoring", "busy"]
TrustLevel = Literal["new", "regular", "trusted"]

ALLOWED_SKILLS = frozenset(
    {
        "python", "javascript", "typescript", "cpp", "c", "csharp", "java", "kotlin", "swift",
        "go", "rust", "php", "ruby", "dart", "sql", "bash", "html", "css",
        "react", "nextjs", "vue", "angular", "svelte", "nodejs", "express", "nestjs",
        "django", "fastapi", "flask", "laravel", "dotnet", "spring", "flutter", "react-native",
        "postgresql", "mysql", "mongodb", "redis", "sqlite", "graphql", "rest-api",
        "docker", "kubernetes", "linux", "git", "aws", "cloudflare", "vercel", "ci-cd",
        "ai-ml", "cybersecurity", "testing", "devops",
    }
)  # fmt: skip


def _clean_display_name(value: str) -> str:
    if any(ch in _DECEPTIVE_BADGE_CHARS for ch in value):
        raise PydanticCustomError(
            "display_name_invalid", "Display names cannot contain checkmark or verification badge symbols"
        )
    return value


class InterestOut(ORMModel):
    id: int
    slug: str
    name_en: str
    name_ar: str


class UserSummary(BaseModel):
    id: int
    username: str
    display_name: str
    avatar_url: str | None = None


class UserCard(UserSummary):
    bio: str | None = None
    interests: list[InterestOut] = []
    followers_count: int = 0
    is_following: bool = False
    follows_you: bool = False


class ProfilePrivacy(BaseModel):
    show_location: bool = True
    show_social_links: bool = True
    show_github: bool = True
    show_availability: bool = True


DEFAULT_PRIVACY = {
    "show_location": True,
    "show_social_links": True,
    "show_github": True,
    "show_availability": True,
}


class ProfileOut(UserCard):
    location: str | None = None
    website: str | None = None
    github_url: str | None = None
    linkedin_url: str | None = None
    twitter_url: str | None = None
    skills: list[str] = []
    availability: Availability | None = None
    banner_url: str | None = None
    banner_color: str | None = None
    banner_preset: BannerPreset | None = None
    pinned_post_ids: list[int] = []
    privacy_settings: ProfilePrivacy = Field(default_factory=ProfilePrivacy)
    trust_level: TrustLevel = "regular"
    has_github_showcase: bool = False
    created_at: datetime
    following_count: int = 0
    posts_count: int = 0
    is_me: bool = False
    follow_lists_visible: bool = True
    # The viewer has blocked this account (only ever true for the blocker).
    blocked: bool = False


Feed = Literal["for_you", "following", "latest"]
AccentColor = Annotated[str, StringConstraints(pattern=r"^#[0-9a-fA-F]{6}$")]
FontFamily = Literal["tajawal", "alexandria", "system"]
Background = Literal["plain", "dots", "grid", "gradient"]
Density = Literal["comfortable", "compact"]
SiteWidth = Literal["standard", "wide", "full"]
ReadingWidth = Literal["standard", "wide"]


class SettingsOut(ORMModel):
    theme: Literal["light", "dark", "system"]
    language: Literal["ar", "en"]
    accent_color: AccentColor
    font_family: FontFamily
    font_size: int
    background: Background
    density: Density
    site_width: SiteWidth
    reading_width: ReadingWidth
    email_weekly_digest: bool
    default_feed: Feed
    reduce_motion: bool
    discoverable: bool
    show_follow_lists: bool
    mentions_from: Literal["everyone", "following", "none"]
    login_code_required: bool
    email_security_alerts: bool
    email_product_updates: bool
    notify_likes: bool
    notify_comments: bool
    notify_follows: bool
    notify_reposts: bool
    notify_mentions: bool


class SettingsUpdate(BaseModel):
    accent_color: AccentColor | None = None
    font_family: FontFamily | None = None
    font_size: Literal[14, 16, 18, 20] | None = None
    background: Background | None = None
    density: Density | None = None
    site_width: SiteWidth | None = None
    reading_width: ReadingWidth | None = None
    email_weekly_digest: bool | None = None
    theme: Literal["light", "dark", "system"] | None = None
    language: Literal["ar", "en"] | None = None
    default_feed: Feed | None = None
    reduce_motion: bool | None = None
    discoverable: bool | None = None
    show_follow_lists: bool | None = None
    mentions_from: Literal["everyone", "following", "none"] | None = None
    login_code_required: bool | None = None
    email_security_alerts: bool | None = None
    email_product_updates: bool | None = None
    notify_likes: bool | None = None
    notify_comments: bool | None = None
    notify_follows: bool | None = None
    notify_reposts: bool | None = None
    notify_mentions: bool | None = None


class MeOut(BaseModel):
    id: int
    username: str
    email: str
    display_name: str
    bio: str | None = None
    location: str | None = None
    website: str | None = None
    github_url: str | None = None
    linkedin_url: str | None = None
    twitter_url: str | None = None
    skills: list[str] = []
    availability: Availability | None = None
    banner_url: str | None = None
    banner_color: str | None = None
    banner_preset: BannerPreset | None = None
    pinned_post_ids: list[int] = []
    privacy_settings: ProfilePrivacy = Field(default_factory=ProfilePrivacy)
    avatar_url: str | None = None
    interests: list[InterestOut] = []
    onboarding_completed: bool
    email_verified: bool = False
    has_password: bool = True
    is_admin: bool
    trust_level: TrustLevel = "regular"
    # While set, the account can read but not post, comment or repost.
    restricted_until: datetime | None = None
    restriction_reason: str | None = None
    two_factor_enabled: bool = False
    recovery_codes_left: int = 0
    created_at: datetime
    followers_count: int = 0
    following_count: int = 0
    settings: SettingsOut


class ProfileUpdate(BaseModel):
    display_name: DisplayName
    bio: str | None = Field(default=None, max_length=280)
    location: str | None = Field(default=None, max_length=60)
    website: str | None = None
    github_url: str | None = None
    linkedin_url: str | None = None
    twitter_url: str | None = None
    skills: list[str] | None = Field(default=None, max_length=15)
    availability: Availability | None = None
    banner_color: AccentColor | None = None
    banner_preset: BannerPreset | None = None
    pinned_post_ids: list[int] | None = Field(default=None, max_length=4)
    privacy_settings: ProfilePrivacy | None = None

    _clean_bio = field_validator("bio", "location")(clean_optional_text)
    _check_display_name = field_validator("display_name")(_clean_display_name)

    @field_validator("website", "github_url", "linkedin_url", "twitter_url")
    @classmethod
    def _urls(cls, value: str | None) -> str | None:
        return normalize_http_url(value, max_length=200, add_scheme=True)

    @field_validator("skills")
    @classmethod
    def _skills(cls, value: list[str] | None) -> list[str] | None:
        if value is None:
            return None
        cleaned: list[str] = []
        for item in value:
            slug = item.strip().lower()
            if slug in ALLOWED_SKILLS and slug not in cleaned:
                cleaned.append(slug)
        return cleaned[:15]


class IdentityOut(BaseModel):
    provider: Literal["github", "google"]
    provider_username: str | None = None
    provider_email: str | None = None
    created_at: datetime
    last_verified_at: datetime


class GitHubPreferencesIn(BaseModel):
    show_on_profile: bool | None = None
    show_contributions: bool | None = None
    selected_repos: list[str] | None = Field(default=None, max_length=12)


class UsernameUpdate(BaseModel):
    username: str

    _username = field_validator("username")(normalize_username)


class EmailUpdate(BaseModel):
    email: EmailStr
    current_password: str = Field(max_length=128)

    @field_validator("email")
    @classmethod
    def _lower(cls, value: str) -> str:
        return value.lower()


class PasswordUpdate(BaseModel):
    current_password: str = Field(max_length=128)
    new_password: str
    new_password_confirm: str

    _strength = field_validator("new_password")(validate_password_strength)

    @field_validator("new_password_confirm")
    @classmethod
    def _matches(cls, value: str, info) -> str:
        if value != info.data.get("new_password"):
            raise PydanticCustomError("passwords_mismatch", "Passwords do not match")
        return value


class EmailChangeOut(BaseModel):
    """Either the address changed, or a code went to the new one first."""

    status: Literal["updated", "verification_required"]
    user: MeOut | None = None
    challenge: ChallengeOut | None = None


class SessionOut(BaseModel):
    """One signed-in browser, listed under Settings so strangers can be thrown out."""

    id: int
    user_agent: str | None = None
    created_at: datetime
    expires_at: datetime
    remember: bool
    current: bool


class InterestsUpdate(BaseModel):
    interest_ids: list[int] = Field(default_factory=list, max_length=25)


class AccountDelete(BaseModel):
    password: str = Field(max_length=128)


class FollowState(BaseModel):
    user_id: int
    following: bool
    followers_count: int
