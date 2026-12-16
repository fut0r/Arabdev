import { Avatar, Button, Stack, Tooltip, Icon } from '@/ui';

import { useTranslation } from 'react-i18next';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { formatFullDate, formatRelativeTime, initialsOf } from '@/utils/format';
/** A bordered content surface. Used for the feed column and sidebar blocks. */
export function Surface({ component: Element = 'section', children, className = '', ...rest }) {
  return (
    <Element className={'ad-surface ' + className} {...rest}>
      {children}
    </Element>
  );
}
export function SectionHeading({ children, action }) {
  return (
    <Stack direction="row" className="u-align-items-center u-justify-content-space-between u-px-16 u-pt-16 u-pb-8">
      <h2 className="ad-h5">{children}</h2>
      {action}
    </Stack>
  );
}
export function PageHeader({ title, subtitle, action }) {
  return (
    <Stack
      direction="row"
      spacing={2}
      className="u-align-items-center u-justify-content-space-between u-px-16 u-py-16 u-border-bottom-1 u-border-color-border"
    >
      <div className="u-min-width-0">
        <h1 className="ad-h3 ad-truncate">{title}</h1>
        {subtitle && (
          <p className="ad-body2" data-color="text.secondary">
            {subtitle}
          </p>
        )}
      </div>
      {action}
    </Stack>
  );
}
export function UserAvatar({ name, src, size = 40, ...rest }) {
  return (
    <Avatar src={src} alt={name} size={size} {...rest}>
      {initialsOf(name)}
    </Avatar>
  );
}
export function RelativeTime({ iso }) {
  const { language } = usePreferences();
  return (
    <Tooltip title={formatFullDate(iso, language)}>
      <time dateTime={iso} className="u-white-space-nowrap">
        {formatRelativeTime(iso, language)}
      </time>
    </Tooltip>
  );
}
export function ErrorState({ message, onRetry }) {
  const { t } = useTranslation();
  return (
    <Stack role="alert" spacing={1.5} className="u-align-items-center u-py-48 u-px-24 u-text-align-center">
      <Icon name="exclamation-circle" color="error" className="u-font-size-36" aria-hidden />
      <p className="ad-h5">{t('common.somethingWrong')}</p>
      <p className="ad-body2" data-color="text.secondary">
        {message}
      </p>
      {onRetry && (
        <Button variant="outlined" onClick={onRetry}>
          {t('common.retry')}
        </Button>
      )}
    </Stack>
  );
}
