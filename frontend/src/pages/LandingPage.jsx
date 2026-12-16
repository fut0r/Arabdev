import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { newTab } from '@/components/DocLinks';
import { useAuth } from '@/features/auth/AuthProvider';
import { CommunityStats } from '@/features/home/CommunityStats';
import { team } from '@/features/home/team';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { useMediaQuery } from '@/hooks';
import { MobileNavigation } from '@/layouts/MobileNavigation';
import { Navbar } from '@/layouts/Navbar';
import { SiteFooter } from '@/layouts/SiteFooter';
import { HOME_PATH, SITE_URL, SOURCE_URL } from '@/site';
import { Avatar, Button, Icon } from '@/ui';
import { useSeo } from '@/utils/seo';
import './landing.css';

function PlatformPreview() {
  const { language, mode, systemMode } = usePreferences();
  const { t } = useTranslation();
  const scheme = mode === 'system' ? systemMode : mode;
  return (
    <div className="platform-preview">
      <img src="/screenshots/macbook-dashboard-ar-light.webp" width="1600" height="969" alt="" fetchPriority="high" />
      <img
        className="platform-screen"
        src={`/screenshots/explore-${language}-${scheme}.webp`}
        alt={t('home.screenshotAlt')}
        width="1278"
        height="832"
        fetchPriority="high"
      />
    </div>
  );
}

function Welcome() {
  const { t } = useTranslation();
  const { user } = useAuth();
  return (
    <div className="guest-welcome">
      <div className="shell-width">
        <div className="welcome-intro">
          <h1>{t('home.title')}</h1>
          <p>{t('home.lead')}</p>
          <div className="welcome-actions">
            <Button component={Link} to={user ? HOME_PATH : '/register'} variant="contained">
              {t(user ? 'home.openApp' : 'common.signUp')}
            </Button>
            <Button component={Link} to="/explore" variant="outlined" color="inherit">
              {t('home.browse')}
            </Button>
          </div>
          {!user && <small>{t('home.note')}</small>}
        </div>
        <PlatformPreview />
      </div>
    </div>
  );
}

function AboutArabDev({ still }) {
  const { t, i18n } = useTranslation();
  return (
    <section className="shell-width home-about" aria-labelledby="home-about-heading">
      <div>
        <h2 id="home-about-heading">{t('home.aboutTitle')}</h2>
        {t('home.aboutText', { returnObjects: true }).map((text) => (
          <p key={text}>{text}</p>
        ))}
        <Link className="about-more" to="/about">
          {t('home.more')}
          <Icon name={i18n.dir() === 'rtl' ? 'chevron-left' : 'chevron-right'} />
        </Link>
      </div>
      <img
        src={still ? '/illustrations/developer-still.svg' : '/illustrations/developer.svg'}
        alt=""
        loading="lazy"
        decoding="async"
        fetchPriority="low"
        width="1920"
        height="1080"
      />
    </section>
  );
}

function TeamSection() {
  const { t } = useTranslation();
  return (
    <section className="shell-width home-team" aria-labelledby="home-team-heading">
      <h2 id="home-team-heading">{t('home.teamTitle')}</h2>
      <ul>
        {team.map((member) => {
          const { name, role, description } = t('home.team.' + member.id, { returnObjects: true });
          return (
            <li key={member.id}>
              <Avatar
                src={window.location.origin === SITE_URL ? member.avatar : undefined}
                alt=""
                size={90}
                aria-hidden="true"
              >
                {name
                  .split(' ')
                  .map((part) => part[0])
                  .join('')}
              </Avatar>
              <h3>
                {name} <bdi dir="ltr">({member.alias})</bdi>
              </h3>
              <strong>{role}</strong>
              <p>{description}</p>
              <div className="team-links">
                {member.website && (
                  <a
                    href={member.website}
                    {...newTab}
                    aria-label={name + ' · ' + t('home.website')}
                    title={t('home.website')}
                  >
                    <Icon name="globe" />
                  </a>
                )}
                {member.profile && (
                  <Link to={member.profile} aria-label={name + ' · ' + t('home.profile')} title={t('home.profile')}>
                    <Icon name="user" />
                  </Link>
                )}
                {member.github && (
                  <a
                    href={member.github}
                    {...newTab}
                    aria-label={name + ' · ' + t('home.github')}
                    title={t('home.github')}
                  >
                    <Icon name="github" />
                  </a>
                )}
                <a href={'mailto:' + member.email} aria-label={name + ' · ' + t('home.email')} title={member.email}>
                  <Icon name="envelope-o" />
                </a>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function OpenSourceSection({ still }) {
  const { t } = useTranslation();
  return (
    <section className="home-source" aria-labelledby="home-source-heading">
      <div className="shell-width">
        <h2 id="home-source-heading">{t('home.sourceTitle')}</h2>
        <p>{t('home.sourceBody')}</p>
        <div className="source-links">
          <Button variant="outlined" color="inherit" startIcon={<Icon name="github" />} href={SOURCE_URL} {...newTab}>
            {t('home.sourceLink')}
          </Button>
          <a href={SOURCE_URL + '/issues'} {...newTab}>
            {t('footer.report')}
          </a>
          <a href={SOURCE_URL + '/blob/main/CONTRIBUTING.md'} {...newTab}>
            {t('footer.contribute')}
          </a>
          <a href={SOURCE_URL + '/blob/main/LICENSE'} {...newTab}>
            {t('home.license')}
          </a>
        </div>
        <img
          src={still ? '/illustrations/stakeholder-still.svg' : '/illustrations/stakeholder.svg'}
          alt=""
          width="2048"
          height="2048"
          loading="lazy"
          decoding="async"
          fetchPriority="low"
        />
      </div>
    </section>
  );
}

export default function LandingPage() {
  const { t } = useTranslation();
  const { user, status } = useAuth();
  const prefersReducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const still = prefersReducedMotion || status === 'loading' || user?.settings.reduce_motion;
  useSeo({ title: t('home.metaTitle'), description: t('home.lead'), canonical: '/' });
  return (
    <div className="site-shell">
      <a className="skip-content" href="#main">
        {t('common.skipToContent')}
      </a>
      <Navbar />
      <main id="main" tabIndex={-1}>
        <Welcome />
        <AboutArabDev still={still} />
        <CommunityStats />
        <TeamSection />
        <OpenSourceSection still={still} />
      </main>
      <SiteFooter />
      <MobileNavigation />
    </div>
  );
}
