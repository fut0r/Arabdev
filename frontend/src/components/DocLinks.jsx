import { Link } from '@/ui';

import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink } from 'react-router';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { DOC_SITES, SUPPORT_EMAIL } from '@/site';
/**
 * The wiki, privacy policy and patch notes are standalone sites on their own subdomains
 * (wiki., privacy. and patch.arabdev.site). They always open in a new tab, in the reader's language.
 */
export function docUrls(language) {
  return {
    wiki: `${DOC_SITES.wiki}${language}/`,
    privacy: `${DOC_SITES.privacy}${language}/`,
    patchNotes: `${DOC_SITES.patchNotes}${language}/`,
    license: '/LICENSE.txt',
    support: `mailto:${SUPPORT_EMAIL}`,
  };
}
export const newTab = { target: '_blank', rel: 'noopener' };
/** A compact row of footer links: the About and Contact pages, then the documentation sites. */
export function DocLinks({ className = '' }) {
  const { t } = useTranslation();
  const { language } = usePreferences();
  const urls = docUrls(language);
  const links = [
    { to: '/about', label: t('nav.about') },
    { to: '/contact', label: t('nav.contact') },
    { href: urls.wiki, label: t('nav.wiki') },
    { href: urls.privacy, label: t('nav.privacy') },
    { href: urls.patchNotes, label: t('nav.patchNotes') },
    { href: urls.license, label: t('nav.license') },
    { href: urls.support, label: t('nav.support') },
  ];
  return (
    <nav aria-label={t('nav.docs')} className={'ad-doc-links ' + className}>
      {links.map((link, index) => (
        <Fragment key={link.label}>
          {index > 0 && ' · '}
          {'to' in link ? (
            // A page of the app itself: stay in this tab, without a full reload.
            <Link component={RouterLink} to={link.to} color="inherit">
              {link.label}
            </Link>
          ) : (
            <Link href={link.href} color="inherit" {...(link.href.startsWith('mailto:') ? {} : newTab)}>
              {link.label}
            </Link>
          )}
        </Fragment>
      ))}
    </nav>
  );
}
