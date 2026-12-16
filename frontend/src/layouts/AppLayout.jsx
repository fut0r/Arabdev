import { Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet, useMatches } from 'react-router';

import { LoadingState } from '@/components/LoadingState';
import { DiscoveryAdTarget } from '@/features/ads/placements';
import { useAuth } from '@/features/auth/AuthProvider';
import { RestrictionNotice } from '@/features/moderation/RestrictionNotice';
import { OnboardingDialog } from '@/features/onboarding/OnboardingDialog';

import { MobileNavigation } from './MobileNavigation';
import { Navbar } from './Navbar';
import { RightSidebar } from './RightSidebar';
import { SiteFooter } from './SiteFooter';
import { Sidebar } from './Sidebar';
import './shell.css';

export function AppLayout() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [adTarget, setAdTarget] = useState(null);
  const wide = useMatches().some((match) => match.handle?.wide);

  return (
    <div className="site-shell">
      <a className="skip-content" href="#main">
        {t('common.skipToContent')}
      </a>
      <Navbar />
      <div className={wide ? 'shell-width workspace workspace-wide' : 'shell-width workspace'}>
        <Sidebar />
        <main id="main" tabIndex={-1}>
          <RestrictionNotice />
          <Suspense fallback={<LoadingState minHeight={400} />}>
            <DiscoveryAdTarget value={adTarget}>
              <Outlet />
            </DiscoveryAdTarget>
          </Suspense>
        </main>
        {!wide && <RightSidebar adTargetRef={setAdTarget} />}
      </div>
      <SiteFooter />
      <MobileNavigation />
      {user && !user.onboarding_completed && <OnboardingDialog />}
    </div>
  );
}
