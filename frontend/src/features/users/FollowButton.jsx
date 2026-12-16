import { Button } from '@/ui';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { updateUserInCaches } from '@/api/cache';
import { errorMessage } from '@/api/errors';
import { usersApi } from '@/api/users';
import { useNotify } from '@/components/Notifier';
import { useAuth } from '@/features/auth/AuthProvider';
/**
 * Follow / Following. Hovering "Following" reveals "Unfollow" (with a label change, not
 * just a color change). Only change counts once the server confirms the action.
 */
export function FollowButton({ userId, username, following, size = 'small', fullWidth, onChange }) {
  const { t } = useTranslation();
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const notify = useNotify();
  const queryClient = useQueryClient();
  const [hover, setHover] = useState(false);
  const mutation = useMutation({
    mutationFn: (follow) => (follow ? usersApi.follow(userId) : usersApi.unfollow(userId)),
    onSuccess: (state) => {
      updateUserInCaches(queryClient, userId, (card) => ({
        ...card,
        is_following: state.following,
        followers_count: state.followers_count,
      }));
      onChange?.(state.following);
      if (state.following !== following) {
        setUser((current) =>
          current?.id === user.id && Number.isSafeInteger(current.following_count)
            ? { ...current, following_count: Math.max(0, current.following_count + (state.following ? 1 : -1)) }
            : current,
        );
      }
      for (const queryKey of [
        ['feed'],
        ['following', user.username],
        ['followers', username],
        ['recommended'],
        ['profile', user.username],
      ]) {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
    onError: (error) => {
      notify(errorMessage(error, t), 'error');
    },
  });
  if (user?.id === userId) return null;
  const label = following ? (hover ? t('profile.unfollow') : t('profile.followingButton')) : t('profile.follow');
  return (
    <Button
      size={size}
      fullWidth={fullWidth}
      variant={following ? 'outlined' : 'contained'}
      color={following && hover ? 'error' : following ? 'inherit' : 'secondary'}
      disabled={mutation.isPending}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setHover(true)}
      onBlur={() => setHover(false)}
      aria-pressed={following}
      aria-label={`${following ? t('profile.unfollow') : t('profile.follow')} @${username}`}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!user) {
          navigate('/login');
          return;
        }
        mutation.mutate(!following);
      }}
      className="u-min-width-96 u-flex-shrink-0 u-border-radius-4"
    >
      {label}
    </Button>
  );
}
