import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';

import { notificationsApi } from '@/api/misc';
import { moderationApi } from '@/api/moderation';
import { queryKeys } from '@/api/queryKeys';
import { useAuth } from '@/features/auth/AuthProvider';
import { HOME_PATH } from '@/site';
import { Icon } from '@/ui/Icon';

export function useUnreadCount() {
  const { status } = useAuth();
  const { data } = useQuery({
    queryKey: queryKeys.unreadCount,
    queryFn: notificationsApi.unreadCount,
    enabled: status === 'authenticated',
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    staleTime: 15_000,
  });
  return data ?? 0;
}

export function useOpenReports() {
  const { user } = useAuth();
  const { data } = useQuery({
    queryKey: queryKeys.moderationSummary,
    queryFn: moderationApi.summary,
    enabled: Boolean(user?.is_admin),
    refetchInterval: 120_000,
    refetchIntervalInBackground: false,
    staleTime: 60_000,
  });
  return data?.open_cases ?? 0;
}

export const discoveryLinks = [
  { to: '/explore', label: 'nav.explore', icon: 'compass' },
  { to: '/developers', label: 'community.developers', icon: 'users' },
  { to: '/projects', label: 'community.projects', icon: 'code' },
];

export function useAccountLinks() {
  const { user } = useAuth();
  const cases = useOpenReports();
  return [
    { to: '/bookmarks', label: 'nav.bookmarks', icon: 'bookmark-o' },
    { to: '/drafts', label: 'nav.drafts', icon: 'file-text-o' },
    { to: '/my-series', label: 'community.mySeries', icon: 'book' },
    { to: '/settings', label: 'nav.settings', icon: 'cog' },
    ...(user?.is_admin ? [{ to: '/admin/reports', label: 'nav.moderation', icon: 'flag-o', count: cases }] : []),
  ];
}

export function usePrimaryLinks(mobile = false) {
  const { user } = useAuth();
  const unread = useUnreadCount();
  const home = { to: user ? HOME_PATH : '/', label: 'nav.home', icon: 'home' };
  const notifications = { to: '/notifications', label: 'nav.notifications', icon: 'bell-o', count: unread };

  if (mobile && user) {
    return [
      home,
      discoveryLinks[0],
      { to: '/create', label: 'nav.create', icon: 'plus' },
      notifications,
      { to: '/u/' + user.username, label: 'nav.profile', icon: 'user-o' },
    ];
  }
  if (mobile) return [home, ...discoveryLinks, { to: '/login', label: 'common.signIn', icon: 'sign-in' }];
  return [home, ...discoveryLinks, ...(user ? [notifications] : [])];
}

export function NavigationLink({ item, onClick }) {
  const { t } = useTranslation();
  return (
    <NavLink to={item.to} onClick={onClick} className="site-destination">
      <span className="destination-icon">
        <Icon name={item.icon} />
        {item.count > 0 && <span className="destination-count">{item.count > 99 ? '99+' : item.count}</span>}
      </span>
      <span>{t(item.label)}</span>
    </NavLink>
  );
}
