import { IconButton, ListItemIcon, Menu, MenuItem, Icon } from '@/ui';

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNotify } from '@/components/Notifier';
import { useAuth } from '@/features/auth/AuthProvider';
import { useBlockActions } from './BlockControls';
/** The ⋯ menu on someone else's profile: copy the link, their RSS feed, block or unblock. */
export function ProfileMenu({ profile }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const notify = useNotify();
  const [anchor, setAnchor] = useState(null);
  const { ask, dialog } = useBlockActions();
  const close = () => setAnchor(null);
  const copyLink = async () => {
    close();
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/u/${profile.username}`);
      notify(t('common.linkCopied'));
    } catch {
      /* clipboard unavailable */
    }
  };
  return (
    <>
      <IconButton
        aria-label={t('profile.moreActions')}
        aria-haspopup="menu"
        onClick={(event) => setAnchor(event.currentTarget)}
        className="u-border-1 u-border-color-border"
      >
        <Icon name="ellipsis-h" />
      </IconButton>
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={close}>
        <MenuItem onClick={() => void copyLink()}>
          <ListItemIcon>
            <Icon name="link" fontSize="small" />
          </ListItemIcon>
          {t('common.copyLink')}
        </MenuItem>
        <MenuItem component="a" href={`/u/${profile.username}/rss.xml`} target="_blank" rel="noopener" onClick={close}>
          <ListItemIcon>
            <Icon name="rss" fontSize="small" />
          </ListItemIcon>
          {t('profile.rss')}
        </MenuItem>
        {user && (
          <MenuItem
            onClick={() => {
              close();
              ask({ id: profile.id, username: profile.username }, profile.blocked);
            }}
            style={{ color: profile.blocked ? undefined : 'var(--ad-error)' }}
          >
            <ListItemIcon className="u-color-inherit">
              <Icon name="ban" fontSize="small" />
            </ListItemIcon>
            {profile.blocked
              ? t('block.unblockUser', { username: profile.username })
              : t('block.blockUser', { username: profile.username })}
          </MenuItem>
        )}
      </Menu>
      {dialog}
    </>
  );
}
