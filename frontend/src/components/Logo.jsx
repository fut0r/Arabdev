import { Link as RouterLink } from 'react-router';
import { displayFont } from '@/theme/typography';
/** The ArabDev wordmark: one word in Anton, "Arab" in brand red, "Dev" in ink. */
export function Logo({ size = 28, to = '/', onDark = false }) {
  const word = (
    <span
      dir="ltr"
      className="u-line-height-1 u-letter-spacing-0-01em u-white-space-nowrap u-user-select-none u-display-inline-block"
      style={{ fontFamily: displayFont, fontSize: size }}
    >
      <span className="u-color-accent">Arab</span>
      <span style={{ color: onDark ? '#FFFFFF' : 'var(--ad-text)' }}>Dev</span>
    </span>
  );
  if (!to) return word;
  return (
    <RouterLink
      to={to}
      aria-label="ArabDev"
      className="u-text-decoration-none u-display-inline-flex u-align-items-center u-border-radius-4"
    >
      {word}
    </RouterLink>
  );
}
