import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ADSENSE } from '@/site';
const SCRIPT_ID = 'adsbygoogle-script';
// Google marks a unit "filled" or "unfilled" within a second or two. Without either after this
// long, the script was blocked or the site is not serving yet, and the slot gives way.
const GIVE_UP_AFTER_MS = 6000;
/**
 * index.html already loads Google's script; this covers pages that render before it is there.
 * Ads are requested without personalisation, as the privacy policy promises.
 */
function ensureScript() {
  window.adsbygoogle = window.adsbygoogle || [];
  window.adsbygoogle.requestNonPersonalizedAds = 1;
  if (document.getElementById(SCRIPT_ID)) return;
  const script = document.createElement('script');
  script.id = SCRIPT_ID;
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE.client}`;
  document.head.appendChild(script);
}
/**
 * One Google ad unit in a labelled frame. While Google decides, the slot keeps its height so the
 * page does not jump; when there is no ad, the fallback (or nothing) takes its place.
 */
export function GoogleAd({ unit, fallback = null, className }) {
  const { t } = useTranslation();
  const insRef = useRef(null);
  const pushed = useRef(false);
  const [status, setStatus] = useState('loading');
  const config = ADSENSE.units[unit];
  useEffect(() => {
    const element = insRef.current;
    if (!element) return;
    if (!pushed.current) {
      pushed.current = true;
      ensureScript();
      try {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      } catch {
        // A blocked or failed script: the timer below hands the slot to the fallback.
      }
    }
    const read = () => {
      const value = element.getAttribute('data-ad-status');
      if (value === 'filled' || value === 'unfilled') setStatus(value);
    };
    const observer = new MutationObserver(read);
    observer.observe(element, { attributes: true, attributeFilter: ['data-ad-status'] });
    const timer = window.setTimeout(
      () => setStatus((current) => (current === 'loading' ? 'unfilled' : current)),
      GIVE_UP_AFTER_MS,
    );
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, []);
  if (status === 'unfilled') return fallback ? <div className={className}>{fallback}</div> : null;
  const fixed = 'width' in config;
  return (
    <div className={className}>
      <aside
        aria-label={t('ads.googleLabel')}
        className="u-p-12 u-border-radius-4 u-border-1px-dashed u-border-color-strong u-bgcolor-sunken u-overflow-hidden u-text-align-center"
      >
        <p className="ad-caption u-color-muted u-mb-6 u-letter-spacing-0 u-text-align-start">{t('ads.googleLabel')}</p>
        {fixed ? (
          <ins
            ref={insRef}
            className="adsbygoogle u-display-inline-block"
            style={{ width: config.width, height: config.height }}
            data-ad-client={ADSENSE.client}
            data-ad-slot={config.slot}
          />
        ) : (
          <ins
            ref={insRef}
            className="adsbygoogle u-display-block u-width-100pct"
            style={{ minHeight: config.minHeight }}
            data-ad-client={ADSENSE.client}
            data-ad-slot={config.slot}
            data-ad-format={config.format}
            {...('layoutKey' in config ? { 'data-ad-layout-key': config.layoutKey } : {})}
            {...(config.format === 'auto' ? { 'data-full-width-responsive': 'true' } : {})}
          />
        )}
      </aside>
    </div>
  );
}
