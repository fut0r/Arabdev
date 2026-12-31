import { Alert, Button, CircularProgress, Divider, InputAdornment, Link, Stack, TextField, Icon } from '@/ui';
import { GitHubButton } from '@/features/auth/GitHubButton';
import { GoogleButton } from '@/features/auth/GoogleButton';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useNavigate } from 'react-router';
import { authApi } from '@/api/auth';
import { applyFieldErrors, errorMessage } from '@/api/errors';
import { docUrls, newTab } from '@/components/DocLinks';
import { useAuth } from '@/features/auth/AuthProvider';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { PasswordField, PasswordStrength } from '@/features/auth/PasswordField';
import { USERNAME_PATTERN, useUsernameAvailability } from '@/features/auth/useUsernameAvailability';
import { VerifyCode } from '@/features/auth/VerifyCode';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { TurnstileWidget, useTurnstile } from '@/features/security/Turnstile';
import { useSeo } from '@/utils/seo';
import { HOME_PATH } from '@/site';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FIELDS = ['username', 'email', 'password', 'password_confirm'];
export default function RegisterPage() {
  const { t } = useTranslation();
  const { register: createAccount, verifyCode, resendCode } = useAuth();
  const { language } = usePreferences();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState(null);
  const [challenge, setChallenge] = useState(null);
  const turnstile = useTurnstile({ action: 'register' });
  useSeo({ title: t('register.title'), noindex: true });
  const {
    register,
    handleSubmit,
    watch,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm({
    mode: 'onTouched',
    defaultValues: { username: '', email: '', password: '', password_confirm: '', homepage: '' },
  });
  const password = watch('password');
  const availability = useUsernameAvailability(watch('username'));
  const usernameTaken = availability.result && !availability.result.available;
  const checkEmail = async (email) => {
    if (!EMAIL_PATTERN.test(email)) return;
    try {
      const result = await authApi.availability({ email: email.trim() });
      if (result.email && !result.email.available)
        setError('email', { type: 'server', message: t('errors.email_taken') });
    } catch {
      /* the submit will surface real problems */
    }
  };
  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    if (usernameTaken) return;
    try {
      const token = await turnstile.getToken();
      const outcome = await createAccount(
        {
          username: values.username.trim(),
          email: values.email.trim(),
          password: values.password,
          password_confirm: values.password_confirm,
          language,
          homepage: values.homepage,
        },
        token,
      );
      if (outcome.status === 'authenticated') navigate(HOME_PATH, { replace: true });
      else setChallenge(outcome.challenge);
    } catch (error) {
      if (!applyFieldErrors(error, setError, t, FIELDS)) setServerError(errorMessage(error, t));
    } finally {
      // Each token is good for one request.
      turnstile.reset();
    }
  });
  if (challenge) {
    return (
      <AuthLayout>
        <VerifyCode
          challenge={challenge}
          submitLabel={t('register.submit')}
          cancelLabel={t('verify.changeEmail')}
          onVerify={async (code) => {
            await verifyCode(challenge.challenge_id, code);
            navigate(HOME_PATH, { replace: true });
          }}
          onResend={() => resendCode(challenge.challenge_id)}
          onCancel={() => setChallenge(null)}
        />
      </AuthLayout>
    );
  }
  let usernameHelper = t('register.usernameHelp');
  if (errors.username) usernameHelper = errors.username.message;
  else if (usernameTaken) usernameHelper = t(`errors.${availability.result?.code ?? 'username_taken'}`);
  else if (availability.result?.available)
    usernameHelper = t('register.usernameAvailable', { username: availability.value });
  return (
    <AuthLayout>
      <h1 className="ad-h2 u-mb-8">{t('register.title')}</h1>
      <p data-color="text.secondary" className="ad-body1 u-mb-32">
        {t('register.subtitle')}
      </p>

      <GoogleButton />
      <GitHubButton />
      <form noValidate onSubmit={onSubmit}>
        {/* A trap for bots that fill in every field: hidden from people and screen readers,
            with non-autofill autocomplete so browsers never trigger false positives. */}
        <div
          aria-hidden="true"
          className="u-position-absolute u-width-1 u-height-1 u-overflow-hidden u-opacity-0"
          style={{ clipPath: 'inset(50%)', pointerEvents: 'none' }}
        >
          <label>
            Leave this field empty
            <input type="text" tabIndex={-1} autoComplete="new-password" {...register('homepage')} />
          </label>
        </div>
        <Stack spacing={2.25}>
          {serverError && <Alert severity="error">{serverError}</Alert>}
          <TextField
            label={t('register.username')}
            autoComplete="username"
            autoFocus
            fullWidth
            error={Boolean(errors.username) || Boolean(usernameTaken)}
            helperText={usernameHelper}
            slotProps={{
              htmlInput: { dir: 'ltr', maxLength: 20, autoCapitalize: 'none', spellCheck: false },
              input: {
                startAdornment: <InputAdornment position="start">@</InputAdornment>,
                endAdornment: (
                  <InputAdornment position="end">
                    {availability.checking ? (
                      <CircularProgress size={18} aria-label={t('register.checking')} />
                    ) : availability.result?.available && !errors.username ? (
                      <Icon name="check-circle-o" color="success" aria-hidden />
                    ) : null}
                  </InputAdornment>
                ),
              },
              formHelperText: {
                style: availability.result?.available && !errors.username ? { color: 'var(--ad-success)' } : undefined,
              },
            }}
            {...register('username', {
              required: t('errors.required'),
              pattern: { value: USERNAME_PATTERN, message: t('errors.username_invalid') },
              onChange: () => clearErrors('username'),
            })}
          />
          <TextField
            label={t('register.email')}
            type="email"
            autoComplete="email"
            fullWidth
            error={Boolean(errors.email)}
            helperText={errors.email?.message}
            slotProps={{ htmlInput: { dir: 'ltr' } }}
            {...register('email', {
              required: t('errors.required'),
              pattern: { value: EMAIL_PATTERN, message: t('errors.email_invalid') },
              onBlur: (event) => void checkEmail(event.target.value),
            })}
          />
          <PasswordField
            label={t('register.password')}
            autoComplete="new-password"
            fullWidth
            error={Boolean(errors.password)}
            helperText={errors.password?.message ?? t('register.passwordRules')}
            {...register('password', {
              required: t('errors.required'),
              minLength: { value: 8, message: t('errors.password_too_short') },
              maxLength: { value: 128, message: t('errors.password_too_long') },
              validate: (value) => (/[A-Za-z؀-ۿ]/.test(value) && /\d/.test(value)) || t('errors.password_too_weak'),
            })}
          />
          <PasswordStrength password={password} />
          <PasswordField
            label={t('register.confirmPassword')}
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
            {t('register.submit')}
          </Button>
          <p data-color="text.secondary" className="ad-body2 u-text-align-center">
            {t('register.privacyNote')}{' '}
            <Link href={docUrls(language).privacy} {...newTab}>
              {t('register.privacyLink')}
            </Link>
          </p>
        </Stack>
      </form>

      <Divider className="u-my-28 u-color-muted u-font-size-0-875rem">{t('auth.haveAccount')}</Divider>
      <Button component={RouterLink} to="/login" variant="outlined" size="large" fullWidth color="inherit">
        {t('common.signIn')}
      </Button>
    </AuthLayout>
  );
}
