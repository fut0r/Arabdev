export const BANNER_PRESETS = {
  crimson: { background: 'linear-gradient(120deg, #6f0b17 0%, #d0152b 100%)' },
  slate: { background: 'linear-gradient(120deg, #1f2937 0%, #4b5563 100%)' },
  midnight: { background: 'linear-gradient(120deg, #0f172a 0%, #1e3a5f 100%)' },
  grid: {
    backgroundColor: 'var(--ad-sunken)',
    backgroundImage:
      'linear-gradient(to right, var(--ad-border) 1px, transparent 1px), linear-gradient(to bottom, var(--ad-border) 1px, transparent 1px)',
    backgroundSize: '20px 20px',
  },
  dots: {
    backgroundColor: 'var(--ad-sunken)',
    backgroundImage: 'radial-gradient(var(--ad-strong) 1px, transparent 1px)',
    backgroundSize: '14px 14px',
  },
  sunset: { background: 'linear-gradient(120deg, #7c2d12 0%, #b91c1c 100%)' },
};

export function ProfileBanner({ bannerUrl, bannerColor, bannerPreset }) {
  if (!bannerUrl && !bannerColor && !bannerPreset) {
    return null;
  }
  const style = bannerUrl
    ? { backgroundImage: `url(${bannerUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
    : bannerPreset && BANNER_PRESETS[bannerPreset]
      ? BANNER_PRESETS[bannerPreset]
      : { backgroundColor: bannerColor || 'var(--ad-sunken)' };

  return (
    <div
      aria-hidden="true"
      className="u-width-100pct u-border-bottom-1 u-border-color-border"
      style={{ height: 156, ...style }}
    />
  );
}
