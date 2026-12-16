import { useTranslation } from 'react-i18next';

import { NavigationLink, usePrimaryLinks } from './navItems';

export function MobileNavigation() {
  const { t } = useTranslation();
  const links = usePrimaryLinks(true);
  return (
    <nav className="mobile-navigation" aria-label={t('nav.mainNavigation')}>
      {links.map((item) => (
        <NavigationLink key={item.to} item={item} />
      ))}
    </nav>
  );
}
