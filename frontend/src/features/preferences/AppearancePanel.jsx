import { Button, MenuItem, Stack, TextField } from '@/ui';

import { useTranslation } from 'react-i18next';
import { ACCENT_PRESETS } from './appearance';
import { LanguageToggle, ThemeModeToggle } from './AppearanceControls';
import { useAppearance } from './useAppearance';
export function AppearancePanel() {
  const { t } = useTranslation();
  const { appearance, setAppearance, resetAppearance } = useAppearance();
  const choices = {
    font_family: ['tajawal', 'alexandria', 'system'],
    font_size: [14, 16, 18, 20],
    background: ['plain', 'dots', 'grid', 'gradient'],
    density: ['comfortable', 'compact'],
    site_width: ['standard', 'wide', 'full'],
    reading_width: ['standard', 'wide'],
  };
  return (
    <Stack spacing={3} className="u-p-16 u-sm-p-24">
      <p className="ad-body1" data-color="text.secondary">
        {t('appearance.help')}
      </p>
      <div>
        <p className="ad-body1 u-mb-8">{t('settings.theme')}</p>
        <ThemeModeToggle size="medium" />
      </div>
      <div>
        <p className="ad-body1 u-mb-8">{t('settings.language')}</p>
        <LanguageToggle size="medium" />
      </div>
      <div>
        <p className="ad-body1 u-mb-8">{t('appearance.accent_color')}</p>
        <Stack direction="row" className="u-flex-wrap-wrap u-gap-8 u-mb-16">
          {ACCENT_PRESETS.map((color) => (
            <Button
              key={color}
              onClick={() => setAppearance({ accent_color: color })}
              aria-label={`${t('appearance.accent_color')} ${color}`}
              aria-pressed={appearance.accent_color === color}
              className="accent-swatch"
              style={{ backgroundColor: color }}
            />
          ))}
        </Stack>
        <TextField
          type="color"
          label={t('appearance.customColor')}
          value={appearance.accent_color}
          onChange={(e) => setAppearance({ accent_color: e.target.value })}
          className="u-width-160"
        />
      </div>
      <div className="u-display-grid u-grid-template-columns-1fr u-sm-grid-template-columns-1fr-1fr u-gap-24">
        {Object.keys(choices).map((key) => (
          <TextField
            select
            key={key}
            label={t(`appearance.${key}`)}
            value={appearance[key]}
            onChange={(e) =>
              setAppearance({
                [key]: key === 'font_size' ? Number(e.target.value) : e.target.value,
              })
            }
          >
            {choices[key].map((value) => (
              <MenuItem key={value} value={value}>
                {typeof value === 'number' ? `${value}px` : t(`appearance.${value}`)}
              </MenuItem>
            ))}
          </TextField>
        ))}
      </div>
      <div className="u-p-24 u-bgcolor-paper u-border-1 u-border-color-border u-border-radius-4">
        <h3 className="ad-h3 u-mb-8">{t('appearance.preview')}</h3>
        <p className="ad-body1 u-mb-16">{t('appearance.previewText')}</p>
        <Button variant="contained">{t('appearance.previewButton')}</Button>
      </div>
      <Button onClick={resetAppearance} className="u-align-self-flex-start">
        {t('appearance.reset')}
      </Button>
    </Stack>
  );
}
