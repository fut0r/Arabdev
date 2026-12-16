import { Link } from '@/ui';

import { useTranslation } from 'react-i18next';
import { docUrls, newTab } from '@/components/DocLinks';
import { InfoPage, InfoSections } from '@/features/info/InfoPage';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { HELLO_EMAIL, SUPPORT_EMAIL } from '@/site';
import { useSeo } from '@/utils/seo';
function Address({ title, body, email }) {
  return (
    <div className="ad-surface u-p-20 u-border-radius-4">
      <h2 className="ad-h6">{title}</h2>
      <p data-color="text.secondary" className="ad-body1 u-mt-6 u-line-height-1-8">
        {body}
      </p>
      <Link href={`mailto:${email}`} dir="ltr" className="u-display-inline-block u-mt-12 u-font-weight-700">
        {email}
      </Link>
    </div>
  );
}
export default function ContactPage() {
  const { t } = useTranslation();
  const { language } = usePreferences();
  const docs = docUrls(language);
  const sections = t('contact.sections', { returnObjects: true });
  const tips = t('contact.tips', { returnObjects: true });
  useSeo({ title: t('contact.metaTitle'), description: t('contact.metaDescription'), canonical: '/contact' });
  return (
    <InfoPage title={t('contact.title')} lead={t('contact.lead')}>
      <div className="u-mt-24 u-display-grid u-gap-16 u-grid-template-columns-1fr u-sm-grid-template-columns-1fr-1fr">
        <Address title={t('contact.supportTitle')} body={t('contact.supportBody')} email={SUPPORT_EMAIL} />
        <Address title={t('contact.helloTitle')} body={t('contact.helloBody')} email={HELLO_EMAIL} />
      </div>

      <section className="u-mt-32">
        <h2 className="ad-h5 u-mb-8">{t('contact.tipsTitle')}</h2>
        <ul className="u-m-0 u-padding-inline-start-1-25rem u-line-height-1-9">
          {tips.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>
      </section>

      <InfoSections sections={sections} />
      <section className="u-mt-32">
        <h2 className="ad-h5">{t('contact.responseTitle')}</h2>
        <p className="ad-body1 u-mt-8 u-line-height-1-85">{t('contact.response')}</p>
      </section>
      <Link href={docs.wiki} {...newTab} className="u-display-inline-block u-mt-24 u-font-weight-700">
        {t('contact.wikiLink')}
      </Link>
    </InfoPage>
  );
}
