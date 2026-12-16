import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { UserAvatar } from '@/components/common';
import { useAuth } from '@/features/auth/AuthProvider';
import { Button } from '@/ui';
import { Icon } from '@/ui/Icon';

import { NavigationLink, discoveryLinks, useAccountLinks } from './navItems';

function ProfileSummary({ user }) {
  const { t } = useTranslation();
  const url = '/u/' + user.username;
  return (
    <section className="profile-summary" aria-label={t('nav.profile')}>
      <Link to={url} className="summary-identity">
        <UserAvatar name={user.display_name} src={user.avatar_url} size={64} />
        <strong dir="auto">{user.display_name}</strong>
        <bdi dir="ltr">@{user.username}</bdi>
      </Link>
      {user.bio && <p dir="auto">{user.bio}</p>}
      <div className="summary-counts">
        <Link to={url + '/followers'}>
          <strong>{user.followers_count ?? '—'}</strong> {t('profile.followers')}
        </Link>
        <Link to={url + '/following'}>
          <strong>{user.following_count ?? '—'}</strong> {t('profile.following')}
        </Link>
      </div>
    </section>
  );
}

export function Sidebar() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const accountLinks = useAccountLinks();
  const links = user ? accountLinks : discoveryLinks;

  return (
    <aside className="shell-sidebar">
      <div className="sidebar-panel">
        {user && <ProfileSummary user={user} />}
        <nav className="account-links" aria-label={t('nav.quickLinks')}>
          {links.map((item) => (
            <NavigationLink key={item.to} item={item} />
          ))}
        </nav>
      </div>
      {user && (
        <Button variant="contained" component={Link} to="/create" fullWidth startIcon={<Icon name="pencil" />}>
          {t('nav.createPost')}
        </Button>
      )}
      <p className="sidebar-description">{t('nav.footerAbout')}</p>
    </aside>
  );
}
