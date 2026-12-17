import { useQueries } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { queryKeys } from '@/api/queryKeys';
import { usersApi } from '@/api/users';
import { newTab } from '@/components/DocLinks';
import { useAuth } from '@/features/auth/AuthProvider';
import { CommunityStats } from '@/features/home/CommunityStats';
import { ScrollIllustration } from '@/features/home/ScrollIllustration';
import { team } from '@/features/home/team';
import { useInView } from '@/features/home/useInView';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { useMediaQuery } from '@/hooks';
import { MobileNavigation } from '@/layouts/MobileNavigation';
import { Navbar } from '@/layouts/Navbar';
import { SiteFooter } from '@/layouts/SiteFooter';
import { HOME_PATH, SOURCE_URL } from '@/site';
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
      <ScrollIllustration name="developer" still={still} width={1920} height={1080} />
    </section>
  );
}

function TeamSection() {
  const { t } = useTranslation();
  const [section, inView] = useInView();
  const photos = useQueries({
    queries: team.map(({ username }) => ({
      queryKey: queryKeys.profile(username),
      queryFn: () => usersApi.profile(username),
      select: (profile) => profile.avatar_url,
      enabled: inView,
      staleTime: 5 * 60_000,
      retry: false,
    })),
  });
  return (
    <section ref={section} className="shell-width home-team" aria-labelledby="home-team-heading">
      <h2 id="home-team-heading">{t('home.teamTitle')}</h2>
      <ul>
        {team.map((member, index) => {
          const { name, role, description } = t('home.team.' + member.id, { returnObjects: true });
          return (
            <li key={member.id}>
              <Avatar src={photos[index].data} alt="" size={90} aria-hidden="true">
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
                <Link
                  className="team-profile"
                  to={'/u/' + member.username}
                  aria-label={name + ' · ' + t('home.profile') + ' @' + member.username}
                  title={t('home.profile')}
                >
                  <Icon name="user" />
                  <bdi dir="ltr">@{member.username}</bdi>
                </Link>
                <a
                  href={member.github}
                  {...newTab}
                  aria-label={name + ' · ' + t('home.github')}
                  title={t('home.github')}
                >
                  <Icon name="github" />
                </a>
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
        <ScrollIllustration name="stakeholder" still={still} width={2048} height={2048} />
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
      <SiteFooter showControls={false} />
      <MobileNavigation />
    </div>
  );
}
