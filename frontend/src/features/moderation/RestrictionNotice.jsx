import { Alert, AlertTitle, Link } from '@/ui';

import { useTranslation } from 'react-i18next';
import { useAuth } from '@/features/auth/AuthProvider';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { SUPPORT_EMAIL } from '@/site';
import { formatFullDate } from '@/utils/format';
/** Tells a restricted member why they can't publish, and until when. */
export function RestrictionNotice() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { language } = usePreferences();
  // The API sends restricted_until only while the restriction is in force.
  if (!user?.restricted_until) return null;
  return (
    <Alert severity="warning" className="u-mb-0 u-sm-mb-16 u-border-radius-0 u-sm-border-radius-4">
      <AlertTitle className="u-font-weight-700">
        {t('restriction.title', { date: formatFullDate(user.restricted_until, language) })}
      </AlertTitle>
      <p className="ad-body2">{t('restriction.body')}</p>
      {user.restriction_reason && (
        <p dir="auto" className="ad-body2 u-mt-6">
          {t('restriction.reason', { reason: user.restriction_reason })}
        </p>
      )}
      <p className="ad-body2 u-mt-6">
        {t('restriction.appeal')}{' '}
        <Link href={`mailto:${SUPPORT_EMAIL}`} dir="ltr">
          {SUPPORT_EMAIL}
        </Link>
      </p>
    </Alert>
  );
}
