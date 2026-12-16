import { Button, Link, Stack } from '@/ui';

import { useTranslation } from 'react-i18next';
import { Link as RouterLink } from 'react-router';
import { docUrls, newTab } from '@/components/DocLinks';
import { InfoPage, InfoSections } from '@/features/info/InfoPage';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { SOURCE_URL } from '@/site';
import { useSeo } from '@/utils/seo';
export default function AboutPage() {
  const { t } = useTranslation();
  const { language } = usePreferences();
  const docs = docUrls(language);
  const sections = t('about.sections', { returnObjects: true });
  useSeo({ title: t('about.metaTitle'), description: t('about.metaDescription'), canonical: '/about' });
  const links = [
    { href: docs.wiki, label: t('about.linkWiki') },
    { href: `${docs.wiki}#community-guidelines`, label: t('about.linkGuidelines') },
    { href: docs.privacy, label: t('about.linkPrivacy') },
    { href: docs.patchNotes, label: t('about.linkPatchNotes') },
    { href: SOURCE_URL, label: t('about.linkSource') },
  ];
  return (
    <InfoPage title={t('about.title')} lead={t('about.lead')}>
      <InfoSections sections={sections} />
      <section className="u-mt-32">
        <h2 className="ad-h5 u-mb-8">{t('about.linksTitle')}</h2>
        <ul className="u-m-0 u-padding-inline-start-1-25rem u-line-height-2">
          {links.map((link) => (
            <li key={link.href}>
              <Link href={link.href} {...newTab}>
                {link.label}
              </Link>
            </li>
          ))}
          <li>
            <Link component={RouterLink} to="/contact">
              {t('about.linkContact')}
            </Link>
          </li>
        </ul>
      </section>
      <Stack direction="row" className="u-mt-32">
        <Button component={RouterLink} to="/explore" variant="contained">
          {t('about.browse')}
        </Button>
      </Stack>
    </InfoPage>
  );
}
