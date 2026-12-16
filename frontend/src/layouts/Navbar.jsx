import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink } from 'react-router';

import { UserAvatar } from '@/components/common';
import { docUrls, newTab } from '@/components/DocLinks';
import { Logo } from '@/components/Logo';
import { useAuth } from '@/features/auth/AuthProvider';
import { LanguageToggle, ThemeModeToggle } from '@/features/preferences/AppearanceControls';
import { useAppearance } from '@/features/preferences/useAppearance';
import { SearchBar } from '@/features/search/SearchBar';
import { HOME_PATH } from '@/site';
import { Button, Popover } from '@/ui';
import { Icon } from '@/ui/Icon';

import { NavigationLink, useAccountLinks, usePrimaryLinks } from './navItems';

function AccountMenu({ user }) {
  const { t } = useTranslation();
  const { language } = useAppearance();
  const { logout } = useAuth();
  const [anchor, setAnchor] = useState(null);
  const links = useAccountLinks();
  const urls = docUrls(language);
  const docs = [
    { href: urls.wiki, label: 'nav.wiki', icon: 'book' },
    { href: urls.privacy, label: 'nav.privacy', icon: 'lock' },
    { href: urls.patchNotes, label: 'nav.patchNotes', icon: 'list-alt' },
    { href: urls.support, label: 'nav.support', icon: 'envelope-o' },
  ];
  const close = () => setAnchor(null);

  return (
    <>
      <button
        className="account-trigger"
        onClick={(event) => setAnchor(anchor ? null : event.currentTarget)}
        aria-label={t('nav.account')}
        aria-haspopup="dialog"
        aria-expanded={Boolean(anchor)}
        type="button"
      >
        <UserAvatar name={user.display_name} src={user.avatar_url} size={30} />
        <Icon name="caret-down" />
      </button>
      <Popover anchorEl={anchor} open={Boolean(anchor)} onClose={close} align="end" aria-label={t('nav.account')}>
        <div className="account-popup">
          <Link className="account-identity" to={'/u/' + user.username} onClick={close}>
            <UserAvatar name={user.display_name} src={user.avatar_url} size={40} />
            <span>
              <strong dir="auto">{user.display_name}</strong>
              <bdi dir="ltr">@{user.username}</bdi>
            </span>
          </Link>
          <nav className="account-links" aria-label={t('nav.quickLinks')}>
            <NavigationLink
              item={{ to: '/profile/edit', label: 'profile.editProfile', icon: 'pencil' }}
              onClick={close}
            />
            {links.map((item) => (
              <NavigationLink key={item.to} item={item} onClick={close} />
            ))}
          </nav>
          <nav className="account-links" aria-label={t('nav.docs')}>
            {docs.map((doc) => (
              <a key={doc.href} href={doc.href} {...(doc.href === urls.support ? {} : newTab)} onClick={close}>
                <Icon name={doc.icon} />
                {t(doc.label)}
              </a>
            ))}
          </nav>
          <div className="account-preferences">
            <ThemeModeToggle fullWidth />
            <LanguageToggle fullWidth />
          </div>
          <button
            className="account-signout"
            type="button"
            onClick={() => {
              close();
              void logout();
            }}
          >
            <Icon name="sign-out" />
            {t('common.signOut')}
          </button>
        </div>
      </Popover>
    </>
  );
}

function GuestActions() {
  const { t } = useTranslation();
  const { language, setLanguage } = useAppearance();
  const nextLanguage = language === 'ar' ? 'en' : 'ar';
  const label = t(nextLanguage === 'en' ? 'common.english' : 'common.arabic');
  return (
    <div className="guest-actions">
      <button
        type="button"
        className="switch-language"
        onClick={() => setLanguage(nextLanguage)}
        aria-label={t('common.switchLanguage') + ' — ' + label}
        lang={nextLanguage}
      >
        <Icon name="globe" />
        <span>{label}</span>
      </button>
      <Link className="guest-login" to="/login">
        {t('common.signIn')}
      </Link>
      <Button component={Link} to="/register" variant="contained">
        {t('common.signUp')}
      </Button>
    </div>
  );
}

export function Navbar() {
  const { t } = useTranslation();
  const { user, status, restoreSession } = useAuth();
  const links = usePrimaryLinks();
  return (
    <header className="site-header">
      <div className="shell-width site-toolbar">
        <Logo size={28} to={user ? HOME_PATH : '/'} />
        <div className="header-search">
          <SearchBar />
        </div>
        <nav className="desktop-navigation" aria-label={t('nav.mainNavigation')}>
          {links.map((item) => (
            <NavigationLink key={item.to} item={item} />
          ))}
        </nav>
        <div className="toolbar-actions">
          <NavLink className="mobile-search" to="/search" aria-label={t('search.label')}>
            <Icon name="search" />
          </NavLink>
          <NavLink
            className="toolbar-appearance"
            to="/appearance"
            title={t('appearance.title')}
            aria-label={t('appearance.title')}
          >
            <Icon name="sliders" />
          </NavLink>
          {status === 'loading' ? (
            <span role="status">{t('common.loading')}</span>
          ) : status === 'unavailable' ? (
            <Button title={t('auth.restoreFailed')} onClick={restoreSession}>
              {t('common.retry')}
            </Button>
          ) : user ? (
            <AccountMenu user={user} />
          ) : (
            <GuestActions />
          )}
        </div>
      </div>
    </header>
  );
}
