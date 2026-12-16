import { Button } from '@/ui';

import { Link as RouterLink } from 'react-router';
/** An intentional "nothing here yet" with a clear next step. */
export function EmptyState({ icon, title, description, action, compact = false }) {
  return (
    <div
      role="status"
      className="u-text-align-center u-px-24 u-display-flex u-flex-direction-column u-align-items-center u-gap-12"
      style={{ paddingBlock: compact ? 24 : 48 }}
    >
      {icon && (
        <div
          aria-hidden
          className="u-width-56 u-height-56 u-border-radius-50pct u-display-grid u-place-items-center u-bgcolor-subtle u-color-link u-mb-4"
        >
          {icon}
        </div>
      )}
      <h2 className="ad-h4">{title}</h2>
      {description && (
        <p data-color="text.secondary" className="ad-body2 u-max-width-420">
          {description}
        </p>
      )}
      {action && (
        <Button
          variant="contained"
          size="large"
          startIcon={action.icon}
          onClick={action.onClick}
          {...(action.to ? { component: RouterLink, to: action.to } : {})}
          className="u-mt-12"
        >
          {action.label}
        </Button>
      )}
    </div>
  );
}
