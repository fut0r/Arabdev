import { neutralLight, neutralDark, postTextColors } from './colors';
import { FONT_STACKS } from '@/features/preferences/appearance';

export const COLOR_MODE_STORAGE_KEY = 'arabdev.mode';

function luminance(hex) {
  const [r, g, b] = hex
    .slice(1)
    .match(/../g)
    .map((part) => {
      const channel = parseInt(part, 16) / 255;
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function getContrastRatio(a, b) {
  const first = luminance(a),
    second = luminance(b);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

export function accentColors(accent, dark) {
  const paper = dark ? neutralDark.paper : neutralLight.paper;
  const contrast = getContrastRatio(accent, '#FFFFFF') >= 4.5 ? '#FFFFFF' : '#000000';
  let link = accent;
  while (getContrastRatio(link, paper) < 4.5) {
    link =
      '#' +
      link
        .slice(1)
        .match(/../g)
        .map((part) =>
          Math.min(255, Math.max(0, parseInt(part, 16) + (dark ? 12 : -12)))
            .toString(16)
            .padStart(2, '0'),
        )
        .join('');
  }
  return { contrast, link };
}

export function applyAppearance(root, appearance, scheme) {
  const dark = scheme === 'dark';
  const palette = dark ? neutralDark : neutralLight;
  const { contrast, link } = accentColors(appearance.accent_color, dark);
  const font = FONT_STACKS[appearance.font_family];
  const values = {
    bg: palette.background,
    paper: palette.paper,
    sunken: palette.sunken,
    text: palette.textPrimary,
    muted: palette.textSecondary,
    disabled: palette.textMuted,
    border: palette.border,
    strong: palette.borderStrong,
    accent: appearance.accent_color,
    contrast,
    link,
    'font-body': font,
    'font-heading': appearance.font_family === 'tajawal' ? FONT_STACKS.alexandria : font,
    'site-width': { standard: '1128px', wide: '1320px', full: '100%' }[appearance.site_width],
  };
  for (const [name, value] of Object.entries(values)) root.style.setProperty('--ad-' + name, value);
  for (const [name, value] of Object.entries(postTextColors[scheme]))
    root.style.setProperty('--ad-text-' + name, value);
  root.style.fontSize = appearance.font_size + 'px';
  root.dataset.theme = scheme;
  root.dataset.background = appearance.background;
  root.dataset.density = appearance.density;
}
