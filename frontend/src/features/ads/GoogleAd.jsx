import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ADSENSE } from '@/site';
import { ensureAdSense } from './loadAdSense';
import './ad.css';

// AdSense takes the first unprocessed ins on the page. Insert only the unit
// we're about to request so another placement can't claim a hidden slot.
function createUnit(config) {
  const ins = document.createElement('ins');
  ins.className = 'adsbygoogle';
  ins.dataset.adClient = ADSENSE.client;
  ins.dataset.adSlot = config.slot;
  if ('width' in config) {
    ins.style.display = 'inline-block';
    ins.style.width = config.width + 'px';
    ins.style.height = config.height + 'px';
  } else {
    ins.style.display = 'block';
    ins.dataset.adFormat = config.format;
    if (config.layoutKey) ins.dataset.adLayoutKey = config.layoutKey;
    if (config.format === 'auto') ins.dataset.fullWidthResponsive = 'true';
  }
  return ins;
}

export function GoogleAd({ unit, className = '' }) {
  const { t } = useTranslation();
  const host = useRef(null);
  const [empty, setEmpty] = useState(false);
  const config = ADSENSE.units[unit];

  useEffect(() => {
    const container = host.current;
    if (!container || empty) return;
    let visible = false;
    let disposed = false;
    let loading = false;
    let loaded = false;

    const status = new MutationObserver(() => {
      // Slow responses and optimized placements still belong to AdSense.
      if (container.firstElementChild?.dataset.adStatus === 'unfilled') setEmpty(true);
    });
    const viewport = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      request();
    });
    const size = new ResizeObserver(request);
    function stopWatching() {
      viewport.disconnect();
      size.disconnect();
      document.removeEventListener('visibilitychange', request);
    }
    function request() {
      if (disposed || loading || !visible || document.hidden || container.firstElementChild) return;
      if (container.clientWidth < (config.width ?? 1)) return;
      if (!loaded) {
        loading = true;
        ensureAdSense().then((available) => {
          if (disposed) return;
          if (!available) {
            setEmpty(true);
            return;
          }
          loaded = true;
          loading = false;
          // The tab or its layout may have changed during the download.
          request();
        });
        return;
      }

      stopWatching();
      const ins = createUnit(config);
      container.append(ins);
      status.observe(ins, { attributes: true, attributeFilter: ['data-ad-status'] });
      try {
        window.adsbygoogle.push({});
      } catch {
        setEmpty(true);
      }
    }

    viewport.observe(container);
    size.observe(container);
    document.addEventListener('visibilitychange', request);
    return () => {
      disposed = true;
      stopWatching();
      status.disconnect();
    };
  }, [config, empty]);

  if (empty || typeof IntersectionObserver === 'undefined' || typeof ResizeObserver === 'undefined') return null;
  return (
    <aside aria-label={t('ads.googleLabel')} className={'google-ad ' + className}>
      <p className="ad-caption u-color-muted u-mb-6 u-letter-spacing-0">{t('ads.googleLabel')}</p>
      <div ref={host} className="u-text-align-center" style={{ minHeight: config.height ?? config.minHeight }} />
    </aside>
  );
}
