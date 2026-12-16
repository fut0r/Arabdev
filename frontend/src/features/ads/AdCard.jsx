import { Button, Stack, Tooltip, Icon } from '@/ui';

import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink } from 'react-router';
import { adsApi } from '@/api/misc';
import { queryKeys } from '@/api/queryKeys';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
/**
 * A reusable ad unit. It is always labelled "Sponsored" with the sponsor's name, sits on
 * a tinted surface with a dashed frame, and never mimics a post (no avatar, no actions).
 */
export function AdCard({ ad, variant = 'feed' }) {
  const { t } = useTranslation();
  // Same check as the post-login redirect in router/guards.jsx: a single leading slash only.
  // '//evil.com' and '/\evil.com' are protocol-relative URLs browsers resolve off-site, so
  // they must go through the external (target=_blank, rel=sponsored noopener) branch instead.
  const internal = ad.target_url.startsWith('/') && !ad.target_url.startsWith('//') && !ad.target_url.startsWith('/\\');
  const recordClick = () => void adsApi.click(ad.id).catch(() => undefined);
  return (
    <aside
      aria-label={t('ads.label')}
      className="u-position-relative u-p-16 u-border-radius-4 u-border-1px-dashed u-border-color-strong u-bgcolor-sunken"
      style={{ margin: variant === 'feed' ? 12 : 0 }}
    >
      <Stack direction="row" className="u-align-items-center u-justify-content-space-between u-mb-8">
        <p className="ad-overline u-color-muted u-line-height-1-4 u-display-flex u-align-items-center u-gap-6 u-text-transform-none u-letter-spacing-0">
          <span className="u-px-6 u-border-1 u-border-color-muted u-border-radius-4">{t('ads.label')}</span>
          {t('ads.promotedBy', { sponsor: ad.sponsor })}
        </p>
        <Tooltip title={t('ads.whyAd')}>
          <Icon name="info-circle" className="u-font-size-16 u-color-muted" label={t('ads.whyAd')} />
        </Tooltip>
      </Stack>
      <p className="ad-h6 u-mb-4">{ad.title}</p>
      <p data-color="text.secondary" className="ad-body2 u-mb-12">
        {ad.body}
      </p>
      <Button
        size="small"
        variant="outlined"
        color="inherit"
        onClick={recordClick}
        {...(internal
          ? { component: RouterLink, to: ad.target_url }
          : { href: ad.target_url, target: '_blank', rel: 'sponsored noopener noreferrer' })}
      >
        {ad.cta_label}
      </Button>
    </aside>
  );
}
/** Ads for the feed: a predictable pair per page, rotating with the page number. */
export function useFeedAds(page, enabled = true) {
  const { language } = usePreferences();
  const offset = (page - 1) * 2;
  return useQuery({
    queryKey: queryKeys.ads('feed', language, offset),
    queryFn: () => adsApi.list({ placement: 'feed', lang: language, limit: 2, offset }),
    staleTime: 5 * 60_000,
    enabled,
  }).data;
}
export function AdSlot({ placement }) {
  const { language } = usePreferences();
  const { data } = useQuery({
    queryKey: queryKeys.ads(placement, language, 0),
    queryFn: () => adsApi.list({ placement, lang: language, limit: 1, offset: new Date().getDate() }),
    staleTime: 10 * 60_000,
  });
  if (!data?.length) return null;
  return <AdCard ad={data[0]} variant="sidebar" />;
}
