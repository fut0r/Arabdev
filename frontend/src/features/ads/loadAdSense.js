import { ADSENSE, SITE_URL } from '@/site';

let loading;

// A single request per document. Only eligible placements call this loader.
export function ensureAdSense() {
  if (!import.meta.env.PROD || typeof window === 'undefined' || window.location.origin !== SITE_URL) {
    return Promise.resolve(false);
  }

  if (!loading) {
    loading = new Promise((resolve) => {
      const script = document.createElement('script');
      script.id = 'adsbygoogle-script';
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE.client}`;
      const timer = window.setTimeout(() => resolve(false), 15000);
      const finish = (loaded) => {
        window.clearTimeout(timer);
        resolve(loaded);
      };
      script.onload = () => finish(true);
      script.onerror = () => finish(false);
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.requestNonPersonalizedAds = 1;
      document.head.appendChild(script);
    }).catch(() => false);
  }
  return loading;
}
