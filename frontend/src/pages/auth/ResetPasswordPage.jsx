import { Alert, Button, Stack } from '@/ui';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useSearchParams } from 'react-router';
import { authApi } from '@/api/auth';
import { applyFieldErrors, errorMessage } from '@/api/errors';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { PasswordField, PasswordStrength } from '@/features/auth/PasswordField';
import { TurnstileWidget, useTurnstile } from '@/features/security/Turnstile';
import { useSeo } from '@/utils/seo';
export default function ResetPasswordPage() {
  const { t } = useTranslation();
  const turnstile = useTurnstile({ action: 'reset_password' });
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [done, setDone] = useState(false);
  const [serverError, setServerError] = useState(null);
  useSeo({ title: t('auth.resetTitle'), noindex: true });
  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { password: '', password_confirm: '' } });
  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      await authApi.resetPassword({ token, ...values }, await turnstile.getToken());
      setDone(true);
    } catch (error) {
      if (!applyFieldErrors(error, setError, t, ['password', 'password_confirm']))
        setServerError(errorMessage(error, t));
    } finally {
      turnstile.reset();
    }
  });
  return (
    <AuthLayout>
      <h1 className="ad-h2 u-mb-8">{t('auth.resetTitle')}</h1>
      {done ? (
        <Stack spacing={2.5} className="u-mt-24">
          <Alert severity="success">{t('auth.resetDone')}</Alert>
          <Button component={RouterLink} to="/login" variant="contained" size="large">
            {t('common.signIn')}
          </Button>
        </Stack>
      ) : !token ? (
        <Stack spacing={2.5} className="u-mt-24">
          <Alert severity="warning">{t('auth.resetMissingToken')}</Alert>
          <Button component={RouterLink} to="/forgot-password" variant="outlined" color="inherit">
            {t('auth.sendResetLink')}
          </Button>
        </Stack>
      ) : (
        <>
          <p data-color="text.secondary" className="ad-body1 u-mb-32">
            {t('auth.resetSubtitle')}
          </p>
          <form noValidate onSubmit={onSubmit}>
            <Stack spacing={2.25}>
              {serverError && (
                <Alert
                  severity="error"
                  action={
                    <Button component={RouterLink} to="/forgot-password" color="inherit" size="small">
                      {t('auth.sendResetLink')}
                    </Button>
                  }
                >
                  {serverError}
                </Alert>
              )}
              <PasswordField
                label={t('auth.newPassword')}
                autoComplete="new-password"
                autoFocus
                fullWidth
                error={Boolean(errors.password)}
                helperText={errors.password?.message ?? t('register.passwordRules')}
                {...register('password', {
                  required: t('errors.required'),
                  minLength: { value: 8, message: t('errors.password_too_short') },
                })}
              />
              <PasswordStrength password={watch('password')} />
              <PasswordField
                label={t('auth.confirmNewPassword')}
                autoComplete="new-password"
                fullWidth
                error={Boolean(errors.password_confirm)}
                helperText={errors.password_confirm?.message}
                {...register('password_confirm', {
                  required: t('errors.required'),
                  validate: (value, values) => value === values.password || t('errors.passwords_mismatch'),
                })}
              />
              <TurnstileWidget handle={turnstile} />
              <Button type="submit" variant="contained" size="large" fullWidth loading={isSubmitting}>
                {t('auth.resetButton')}
              </Button>
            </Stack>
          </form>
        </>
      )}
    </AuthLayout>
  );
}
