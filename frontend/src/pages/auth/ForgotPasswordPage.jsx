import { Alert, Button, Stack, TextField, Icon } from '@/ui';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink } from 'react-router';
import { authApi } from '@/api/auth';
import { errorMessage } from '@/api/errors';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { TurnstileWidget, useTurnstile } from '@/features/security/Turnstile';
import { useSeo } from '@/utils/seo';
export default function ForgotPasswordPage() {
  const { t } = useTranslation();
  const { direction } = usePreferences();
  const [sentTo, setSentTo] = useState(null);
  const [serverError, setServerError] = useState(null);
  const turnstile = useTurnstile({ action: 'forgot_password' });
  useSeo({ title: t('auth.forgotTitle'), noindex: true });
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { email: '', homepage: '' } });
  const onSubmit = handleSubmit(async ({ email, homepage }) => {
    setServerError(null);
    try {
      await authApi.forgotPassword(email.trim(), await turnstile.getToken(), homepage);
      setSentTo(email.trim());
    } catch (error) {
      setServerError(errorMessage(error, t));
    } finally {
      turnstile.reset();
    }
  });
  const backIcon = <Icon name="arrow-left" style={{ transform: direction === 'rtl' ? 'scaleX(-1)' : undefined }} />;
  return (
    <AuthLayout>
      <h1 className="ad-h2 u-mb-8">{t('auth.forgotTitle')}</h1>
      {sentTo ? (
        <Stack spacing={2.5} className="u-mt-24">
          <Alert icon={<Icon name="envelope-open-o" />} severity="success">
            {t('auth.resetSent', { email: sentTo })}
          </Alert>
          {import.meta.env.DEV && (
            <p className="ad-body2" data-color="text.secondary">
              {t('auth.resetDevHint')}
            </p>
          )}
          <Button component={RouterLink} to="/login" startIcon={backIcon} color="inherit">
            {t('auth.backToSignIn')}
          </Button>
        </Stack>
      ) : (
        <>
          <p data-color="text.secondary" className="ad-body1 u-mb-32">
            {t('auth.forgotSubtitle')}
          </p>
          <form noValidate onSubmit={onSubmit}>
            <input
              type="text"
              tabIndex={-1}
              autoComplete="new-password"
              aria-hidden="true"
              style={{
                position: 'absolute',
                width: 1,
                height: 1,
                padding: 0,
                margin: -1,
                overflow: 'hidden',
                clip: 'rect(0, 0, 0, 0)',
                whiteSpace: 'nowrap',
                border: 0,
              }}
              {...register('homepage')}
            />
            <Stack spacing={2.25}>
              {serverError && <Alert severity="error">{serverError}</Alert>}
              <TextField
                label={t('auth.email')}
                type="email"
                autoComplete="email"
                autoFocus
                fullWidth
                error={Boolean(errors.email)}
                helperText={errors.email?.message}
                slotProps={{ htmlInput: { dir: 'ltr' } }}
                {...register('email', {
                  required: t('errors.required'),
                  pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: t('errors.email_invalid') },
                })}
              />
              <TurnstileWidget handle={turnstile} />
              <Button type="submit" variant="contained" size="large" fullWidth loading={isSubmitting}>
                {t('auth.sendResetLink')}
              </Button>
              <Button component={RouterLink} to="/login" startIcon={backIcon} color="inherit">
                {t('auth.backToSignIn')}
              </Button>
            </Stack>
          </form>
        </>
      )}
    </AuthLayout>
  );
}
