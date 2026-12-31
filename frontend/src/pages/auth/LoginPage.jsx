import { Alert, Button, Checkbox, Divider, FormControlLabel, Link, Stack, TextField } from '@/ui';
import { GitHubButton } from '@/features/auth/GitHubButton';
import { GoogleButton } from '@/features/auth/GoogleButton';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router';
import { errorMessage } from '@/api/errors';
import { useAuth } from '@/features/auth/AuthProvider';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { PasswordField } from '@/features/auth/PasswordField';
import { VerifyCode } from '@/features/auth/VerifyCode';
import { TurnstileWidget, useTurnstile } from '@/features/security/Turnstile';
import { useDocumentTitle } from '@/hooks';
import { HOME_PATH } from '@/site';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export default function LoginPage() {
  const { t } = useTranslation();
  const { login, verifyCode, resendCode } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [serverError, setServerError] = useState(null);
  const [challenge, setChallenge] = useState(null);
  const turnstile = useTurnstile({ action: 'login' });
  useDocumentTitle(t('auth.signInTitle'));
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { email: '', password: '', remember: true, homepage: '' } });
  const goHome = () => {
    const from = location.state?.from;
    navigate(from && from.startsWith('/') && !from.startsWith('//') && !from.startsWith('/\\') ? from : HOME_PATH, {
      replace: true,
    });
  };
  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      const token = await turnstile.getToken();
      const outcome = await login(values.email.trim(), values.password, values.remember, token, values.homepage);
      if (outcome.status === 'authenticated') goHome();
      else setChallenge(outcome.challenge);
    } catch (error) {
      setServerError(errorMessage(error, t));
    } finally {
      // Each token is good for one request, so throw it away either way.
      turnstile.reset();
    }
  });
  if (challenge) {
    return (
      <AuthLayout>
        <VerifyCode
          challenge={challenge}
          submitLabel={t('auth.signInButton')}
          cancelLabel={t('verify.useAnotherAccount')}
          onVerify={async (code) => {
            await verifyCode(challenge.challenge_id, code);
            goHome();
          }}
          onResend={() => resendCode(challenge.challenge_id)}
          onCancel={() => setChallenge(null)}
        />
      </AuthLayout>
    );
  }
  return (
    <AuthLayout>
      <h1 className="ad-h2 u-mb-8">{t('auth.signInTitle')}</h1>
      <p data-color="text.secondary" className="ad-body1 u-mb-32">
        {t('auth.signInSubtitle')}
      </p>

      <GoogleButton />
      <GitHubButton />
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
          {serverError && (
            <Alert severity="error" role="alert">
              {serverError}
            </Alert>
          )}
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
              pattern: { value: EMAIL_PATTERN, message: t('errors.email_invalid') },
            })}
          />
          <PasswordField
            label={t('auth.password')}
            autoComplete="current-password"
            fullWidth
            error={Boolean(errors.password)}
            helperText={errors.password?.message}
            {...register('password', { required: t('errors.required') })}
          />
          <Stack
            direction="row"
            className="u-align-items-center u-justify-content-space-between u-flex-wrap-wrap u-gap-8"
          >
            <FormControlLabel
              control={<Checkbox defaultChecked {...register('remember')} />}
              label={t('auth.rememberMe')}
            />
            <Link component={RouterLink} to="/forgot-password" variant="body2">
              {t('auth.forgotPassword')}
            </Link>
          </Stack>
          <TurnstileWidget handle={turnstile} />
          <Button type="submit" variant="contained" size="large" fullWidth loading={isSubmitting}>
            {t('auth.signInButton')}
          </Button>
        </Stack>
      </form>

      <Divider className="u-my-28 u-color-muted u-font-size-0-875rem">{t('auth.noAccount')}</Divider>
      <Button component={RouterLink} to="/register" variant="outlined" size="large" fullWidth color="inherit">
        {t('auth.createAccount')}
      </Button>
    </AuthLayout>
  );
}
