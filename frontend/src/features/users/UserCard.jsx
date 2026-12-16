import { Chip, Link, Stack } from '@/ui';

import { useTranslation } from 'react-i18next';
import { Link as RouterLink } from 'react-router';
import { UserAvatar } from '@/components/common';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { FollowButton } from './FollowButton';
export function interestName(interest, language) {
  return language === 'ar' ? interest.name_ar : interest.name_en;
}
/** A developer in a list: who they are, what they work on, and a follow action. */
export function UserCard({ user, dense = false, onFollowChange }) {
  const { t } = useTranslation();
  const { language } = usePreferences();
  const profileUrl = `/u/${user.username}`;
  return (
    <Stack
      direction="row"
      spacing={1.5}
      className="u-px-16 u-position-relative"
      style={{ alignItems: dense ? 'center' : 'flex-start', paddingBlock: (dense ? 1.25 : 2) * 8 }}
    >
      <RouterLink to={profileUrl} aria-label={user.display_name.trim() || user.username}>
        <UserAvatar name={user.display_name || user.username} src={user.avatar_url} size={dense ? 40 : 48} />
      </RouterLink>
      <div className="u-flex-1 u-min-width-0">
        <Stack direction="row" spacing={1} className="u-align-items-center u-min-width-0">
          <Link component={RouterLink} to={profileUrl} color="text.primary" noWrap className="u-font-weight-700">
            {user.display_name.trim() || user.username}
          </Link>
          {user.follows_you && (
            <Chip label={t('profile.followsYou')} size="small" className="u-height-20 u-font-size-0-7rem" />
          )}
        </Stack>
        <p data-color="text.secondary" className="ad-body2 ad-truncate">
          <RouterLink to={profileUrl} data-color="text.secondary">
            <bdi dir="ltr">@{user.username}</bdi>
          </RouterLink>
        </p>
        {!dense && user.bio && (
          <p className="ad-body2 u-mt-4 u-display-neg-webkit-box u--webkit-line-clamp-2 u--webkit-box-orient-vertical u-overflow-hidden">
            {user.bio}
          </p>
        )}
        {!dense && user.interests.length > 0 && (
          <Stack direction="row" spacing={0.75} className="u-flex-wrap-wrap u-mt-8">
            {user.interests.slice(0, 4).map((interest) => (
              <Chip key={interest.id} label={interestName(interest, language)} size="small" variant="outlined" />
            ))}
          </Stack>
        )}
      </div>
      <div className="u-position-relative u-z-index-1">
        <FollowButton
          userId={user.id}
          username={user.username}
          following={user.is_following}
          onChange={onFollowChange}
        />
      </div>
    </Stack>
  );
}
