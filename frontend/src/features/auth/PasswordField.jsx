import { IconButton, InputAdornment, LinearProgress, TextField, Icon } from '@/ui';

import { forwardRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
export const PasswordField = forwardRef(function PasswordField(props, ref) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  return (
    <TextField
      {...props}
      inputRef={ref}
      type={visible ? 'text' : 'password'}
      slotProps={{
        ...props.slotProps,
        htmlInput: { dir: 'ltr', ...props.slotProps?.htmlInput },
        input: {
          endAdornment: (
            <InputAdornment position="end">
              <IconButton
                onClick={() => setVisible((v) => !v)}
                edge="end"
                aria-label={visible ? t('auth.hidePassword') : t('auth.showPassword')}
                aria-pressed={visible}
              >
                {visible ? <Icon name="eye-slash" /> : <Icon name="eye" />}
              </IconButton>
            </InputAdornment>
          ),
        },
      }}
    />
  );
});
/** 0–4, a quick client-side estimate. The server enforces the real rules. */
export function passwordScore(password) {
  if (!password) return 0;
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score += 1;
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) score = Math.min(score, 1);
  return Math.min(score, 4);
}
export function PasswordStrength({ password }) {
  const { t } = useTranslation();
  if (!password) return null;
  const score = passwordScore(password);
  const levels = [
    { label: t('register.strengthWeak'), color: 'error' },
    { label: t('register.strengthWeak'), color: 'error' },
    { label: t('register.strengthFair'), color: 'warning' },
    { label: t('register.strengthGood'), color: 'success' },
    { label: t('register.strengthStrong'), color: 'success' },
  ];
  const level = levels[score];
  return (
    <div className="u-mt-neg-8" aria-live="polite">
      <LinearProgress
        variant="determinate"
        value={Math.max(score, 1) * 25}
        color={level.color}
        className="u-height-4 u-border-radius-4"
        aria-label={t('register.strength', { level: level.label })}
      />
      <span className="ad-caption" data-color="text.secondary">
        {t('register.strength', { level: level.label })}
      </span>
    </div>
  );
}
