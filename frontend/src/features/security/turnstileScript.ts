/**
 * Cloudflare Turnstile: the browser solves a challenge, the server checks the result.
 *
 * The script is fetched once per page and only when a widget is actually needed, so a
 * visitor who never opens a protected form never loads it. The site key is public by
 * design; the secret key lives on the server and never reaches this code.
 */

const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const SCRIPT_ID = 'cf-turnstile-script';

export interface TurnstileRenderOptions {
  sitekey: string;
  action?: string;
  theme?: 'light' | 'dark' | 'auto';
  language?: string;
  size?: 'normal' | 'flexible' | 'compact';
  /** 'execute' waits for turnstile.execute(); 'render' starts straight away. */
  execution?: 'render' | 'execute';
  /** 'interaction-only' keeps the widget invisible unless it has to ask something. */
  appearance?: 'always' | 'execute' | 'interaction-only';
  retry?: 'auto' | 'never';
  'refresh-expired'?: 'auto' | 'manual' | 'never';
  callback?: (token: string) => void;
  'error-callback'?: (code?: string) => void;
  'expired-callback'?: () => void;
  'timeout-callback'?: () => void;
}

export interface TurnstileApi {
  render: (element: HTMLElement | string, options: TurnstileRenderOptions) => string | undefined;
  reset: (widgetId?: string) => void;
  remove: (widgetId?: string) => void;
  execute: (element?: HTMLElement | string, options?: TurnstileRenderOptions) => void;
  getResponse: (widgetId?: string) => string | undefined;
  isExpired: (widgetId?: string) => boolean;
  ready: (callback: () => void) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let loader: Promise<TurnstileApi> | null = null;

/** Loads the Turnstile script once and resolves with its API. */
export function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (loader) return loader;

  loader = new Promise<TurnstileApi>((resolve, reject) => {
    const existing = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
    const script = existing ?? document.createElement('script');
    const timeout = window.setTimeout(fail, 15000);
    function fail() {
      window.clearTimeout(timeout);
      script.removeEventListener('load', done);
      script.removeEventListener('error', fail);
      script.remove();
      loader = null;
      reject(new Error('Turnstile could not be loaded'));
    }
    function done() {
      window.clearTimeout(timeout);
      script.removeEventListener('error', fail);
      if (window.turnstile) resolve(window.turnstile);
      else fail();
    }
    script.addEventListener('load', done, { once: true });
    script.addEventListener('error', fail, { once: true });
    if (!existing) {
      script.id = SCRIPT_ID;
      script.src = SCRIPT_URL;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    } else if (window.turnstile) {
      done();
    }
  });
  return loader;
}
