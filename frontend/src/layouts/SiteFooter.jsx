import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { docUrls, newTab } from '@/components/DocLinks';
import { Logo } from '@/components/Logo';
import { useAppearance } from '@/features/preferences/useAppearance';
import { CURRENT_YEAR, HELLO_EMAIL, SOURCE_URL, SUPPORT_EMAIL } from '@/site';

export function SiteFooter({ showControls = true }) {
  const { t } = useTranslation();
  const { language, setLanguage, mode, setMode } = useAppearance();
  const docs = docUrls(language);
  return (
    <footer className="shell-footer">
      <div className="shell-width footer-columns">
        <div className="footer-brand">
          <Logo size={24} to={null} />
          <p>{t('nav.footerAbout')}</p>
          <span dir="ltr">
            © {CURRENT_YEAR} ArabDev ·{' '}
            <a href={docs.license} {...newTab}>
              GPL-3.0-or-later
            </a>
          </span>
          {showControls && (
            <div className="footer-controls">
              <select aria-label={t('common.language')} value={language} onChange={(e) => setLanguage(e.target.value)}>
                <option value="ar" lang="ar">
                  العربية
                </option>
                <option value="en" lang="en">
                  English
                </option>
              </select>
              <select aria-label={t('settings.theme')} value={mode} onChange={(e) => setMode(e.target.value)}>
                <option value="system">{t('common.themeSystem')}</option>
                <option value="light">{t('common.themeLight')}</option>
                <option value="dark">{t('common.themeDark')}</option>
              </select>
            </div>
          )}
        </div>
        <nav aria-label={t('footer.platform')}>
          <h2>{t('footer.platform')}</h2>
          <Link to="/">{t('nav.home')}</Link>
          <Link to="/explore">{t('explore.title')}</Link>
          <Link to="/explore?sort=latest">{t('home.latestTitle')}</Link>
          <Link to="/explore">{t('search.tags')}</Link>
          <a href="/tools/bidi">{t('bidi.title')}</a>
          <Link to="/about">{t('nav.about')}</Link>
        </nav>
        <nav aria-label={t('footer.resources')}>
          <h2>{t('footer.resources')}</h2>
          <a href={docs.wiki} {...newTab}>
            {t('nav.wiki')}
          </a>
          <a href={docs.patchNotes} {...newTab}>
            {t('nav.patchNotes')}
          </a>
          <a href={SOURCE_URL} {...newTab}>
            GitHub
          </a>
          <a href={SOURCE_URL + '/issues'} {...newTab}>
            {t('footer.report')}
          </a>
          <a href={SOURCE_URL + '/blob/main/CONTRIBUTING.md'} {...newTab}>
            {t('footer.contribute')}
          </a>
        </nav>
        <nav className="footer-help" aria-label={t('footer.help')}>
          <h2>{t('footer.help')}</h2>
          <a href={docs.privacy} {...newTab}>
            {t('nav.privacy')}
          </a>
          <a href={docs.wiki + '#community-guidelines'} {...newTab}>
            {t('about.linkGuidelines')}
          </a>
          <Link to="/contact">{t('nav.contact')}</Link>
          <a dir="ltr" href={'mailto:' + SUPPORT_EMAIL}>
            {SUPPORT_EMAIL}
          </a>
          <a dir="ltr" href={'mailto:' + HELLO_EMAIL}>
            {HELLO_EMAIL}
          </a>
        </nav>
        <div className="footer-response">{t('contact.response')}</div>
      </div>
    </footer>
  );
}
