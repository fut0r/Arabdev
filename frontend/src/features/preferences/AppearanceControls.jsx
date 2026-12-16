import { ToggleButton, ToggleButtonGroup, Icon } from '@/ui';

import { useTranslation } from 'react-i18next';
import { useAppearance } from './useAppearance';
export function ThemeModeToggle({ fullWidth = false, size = 'small' }) {
  const { t } = useTranslation();
  const { mode, setMode } = useAppearance();
  const options = [
    { value: 'light', label: t('common.themeLight'), icon: <Icon name="sun-o" fontSize="small" /> },
    { value: 'dark', label: t('common.themeDark'), icon: <Icon name="moon-o" fontSize="small" /> },
    { value: 'system', label: t('common.themeSystem'), icon: <Icon name="adjust" fontSize="small" /> },
  ];
  return (
    <ToggleButtonGroup
      value={mode}
      exclusive
      size={size}
      fullWidth={fullWidth}
      onChange={(_, value) => value && setMode(value)}
      aria-label={t('settings.theme')}
    >
      {options.map((option) => (
        <ToggleButton
          key={option.value}
          value={option.value}
          className="u-gap-6 u-text-transform-none u-font-weight-700"
        >
          {option.icon}
          {option.label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
export function LanguageToggle({ fullWidth = false, size = 'small' }) {
  const { t } = useTranslation();
  const { language, setLanguage } = useAppearance();
  return (
    <ToggleButtonGroup
      value={language}
      exclusive
      size={size}
      fullWidth={fullWidth}
      onChange={(_, value) => value && setLanguage(value)}
      aria-label={t('common.language')}
    >
      <ToggleButton value="ar" lang="ar" className="u-text-transform-none u-font-weight-700">
        العربية
      </ToggleButton>
      <ToggleButton value="en" lang="en" className="u-text-transform-none u-font-weight-700">
        English
      </ToggleButton>
    </ToggleButtonGroup>
  );
}
