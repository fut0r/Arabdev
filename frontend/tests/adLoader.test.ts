import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { ADSENSE } from '@/site';

afterEach(() => {
  document.getElementById('adsbygoogle-script')?.remove();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('AdSense publisher integration', () => {
  it('keeps the account and ads.txt in sync without a global ad request', () => {
    const html = readFileSync('index.html', 'utf8');
    expect(html).toContain(`name="google-adsense-account" content="${ADSENSE.client}"`);
    expect(html).not.toContain('adsbygoogle.js');
    const records = readFileSync('public/ads.txt', 'utf8')
      .split(/\r?\n/)
      .filter((line) => line && !line.startsWith('#'));
    expect(records).toEqual([`google.com, ${ADSENSE.client.slice(3)}, DIRECT, f08c47fec0942fa0`]);
  });

  it('never calls Google from a preview or local origin', async () => {
    vi.stubEnv('PROD', true);
    const { ensureAdSense } = await import('@/features/ads/loadAdSense');
    await expect(ensureAdSense()).resolves.toBe(false);
    expect(document.querySelector('script[src*="adsbygoogle"]')).toBeNull();
  });

  it.each(['load', 'error'])('shares a single request and handles %s', async (event) => {
    vi.stubEnv('PROD', true);
    vi.stubGlobal('window', { location: { origin: 'https://arabdev.site' }, setTimeout, clearTimeout });
    const { ensureAdSense } = await import('@/features/ads/loadAdSense');
    const one = ensureAdSense();
    expect(ensureAdSense()).toBe(one);
    const scripts = document.querySelectorAll<HTMLScriptElement>('script[src*="adsbygoogle"]');
    expect(scripts).toHaveLength(1);
    const script = scripts[0];
    expect(script.src).toBe(
      'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-9780622975838808',
    );
    expect(script.async).toBe(true);
    expect(script.crossOrigin).toBe('anonymous');
    script.dispatchEvent(new Event(event));
    await expect(one).resolves.toBe(event === 'load');
  });
});
