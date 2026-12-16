import { Alert, Button, Stack, TextField, Icon } from '@/ui';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/api/errors';
const CODE_LENGTH = 6;
// Recovery codes look like "k7f2q-9zpx3": ten letters and digits, with a dash in the middle.
const RECOVERY_LENGTH = 11;
/** Six digits, or (for app sign-in) something shaped like a recovery code. */
function isComplete(value, appCode) {
  if (/^\d{6}$/.test(value)) return true;
  return appCode && value.replace(/[^a-z0-9]/g, '').length === 10;
}
/** Seconds left, counted down once a second. Restarts for every new code (`startedBy`). */
function useCountdown(seconds, startedBy) {
  const [left, setLeft] = useState(seconds);
  const [start, setStart] = useState(startedBy);
  if (start !== startedBy) {
    setStart(startedBy);
    setLeft(seconds);
  }
  useEffect(() => {
    if (seconds <= 0) return;
    const timer = window.setInterval(() => setLeft((value) => (value <= 1 ? 0 : value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [seconds, startedBy]);
  return left;
}
function clock(seconds) {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}
/**
 * The second step of anything that emails a code: sign-in, sign-up, and changing an
 * email address or password. One input, a resend button with its own cooldown, and a
 * way back.
 */
export function VerifyCode({ challenge, onVerify, onResend, onCancel, cancelLabel, submitLabel }) {
  const { t } = useTranslation();
  const [current, setCurrent] = useState(challenge);
  const [code, setCode] = useState('');
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [pending, setPending] = useState(false);
  const [resending, setResending] = useState(false);
  const submitted = useRef(false);
  // A new challenge from the parent replaces the one shown, without an extra render pass.
  const [given, setGiven] = useState(challenge);
  if (given !== challenge) {
    setGiven(challenge);
    setCurrent(challenge);
  }
  const resendIn = useCountdown(current.resend_in, current);
  const expiresIn = useCountdown(current.expires_in, current);
  const submit = useCallback(
    async (value) => {
      setPending(true);
      setError(null);
      setNotice(null);
      try {
        await onVerify(value);
      } catch (failure) {
        setError(errorMessage(failure, t));
        setCode('');
        submitted.current = false;
      } finally {
        setPending(false);
      }
    },
    [onVerify, t],
  );
  // A code from an authenticator app, instead of one sent by email.
  const appCode = current.purpose === 'login_2fa';
  const onChange = (raw) => {
    const value = appCode
      ? raw
          .toLowerCase()
          .replace(/[^a-z0-9-]/g, '')
          .slice(0, RECOVERY_LENGTH)
      : raw.replace(/\D/g, '').slice(0, CODE_LENGTH);
    setCode(value);
    setError(null);
    // Six digits in means the visitor is done typing: no need to press a button.
    if (/^\d{6}$/.test(value) && !submitted.current) {
      submitted.current = true;
      void submit(value);
    }
  };
  const resend = async () => {
    setResending(true);
    setError(null);
    try {
      const refreshed = await onResend();
      setCurrent(refreshed);
      setCode('');
      submitted.current = false;
      setNotice(t('verify.resent'));
    } catch (failure) {
      setError(errorMessage(failure, t));
    } finally {
      setResending(false);
    }
  };
  return (
    <Stack spacing={2.5}>
      {appCode ? (
        <div>
          <Icon name="lock" color="primary" className="u-font-size-34 u-mb-8" />
          <h2 className="ad-h3 u-mb-4">{t('verify.appTitle')}</h2>
          <p className="ad-body1" data-color="text.secondary">
            {t('verify.appSubtitle')}
          </p>
        </div>
      ) : (
        <div>
          <Icon name="envelope-o" color="primary" className="u-font-size-34 u-mb-8" />
          <h2 className="ad-h3 u-mb-4">{t('verify.title')}</h2>
          <p className="ad-body1" data-color="text.secondary">
            {t('verify.subtitle')} <b dir="ltr">{current.email}</b>
          </p>
        </div>
      )}

      {error && (
        <Alert severity="error" role="alert">
          {error}
        </Alert>
      )}
      {notice && !error && <Alert severity="success">{notice}</Alert>}

      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (isComplete(code, appCode)) void submit(code);
        }}
      >
        <Stack spacing={2}>
          <TextField
            label={appCode ? t('verify.appCodeLabel') : t('verify.codeLabel')}
            value={code}
            onChange={(event) => onChange(event.target.value)}
            autoFocus
            fullWidth
            disabled={pending}
            slotProps={{
              htmlInput: {
                dir: 'ltr',
                inputMode: appCode ? 'text' : 'numeric',
                autoComplete: 'one-time-code',
                autoCapitalize: 'none',
                spellCheck: false,
                maxLength: appCode ? RECOVERY_LENGTH : CODE_LENGTH,
                'aria-label': appCode ? t('verify.appCodeLabel') : t('verify.codeLabel'),
                style: { textAlign: 'center', fontSize: '1.6rem', letterSpacing: '0.5em', fontWeight: 700 },
              },
            }}
            helperText={expiresIn > 0 ? t('verify.expiresIn', { time: clock(expiresIn) }) : t('verify.expired')}
          />
          <Button
            type="submit"
            variant="contained"
            size="large"
            fullWidth
            loading={pending}
            disabled={!isComplete(code, appCode)}
          >
            {submitLabel ?? t('verify.submit')}
          </Button>
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1}
            className="u-justify-content-space-between u-sm-align-items-center"
          >
            {appCode ? (
              <div />
            ) : (
              <Button
                onClick={() => void resend()}
                disabled={resendIn > 0 || resending}
                loading={resending}
                size="small"
              >
                {resendIn > 0 ? t('verify.resendIn', { seconds: resendIn }) : t('verify.resend')}
              </Button>
            )}
            {onCancel && (
              <Button onClick={onCancel} color="inherit" size="small">
                {cancelLabel ?? t('common.cancel')}
              </Button>
            )}
          </Stack>
        </Stack>
      </form>

      <p className="ad-body2" data-color="text.secondary">
        {appCode ? t('verify.appHint') : t('verify.spamHint')}
      </p>
    </Stack>
  );
}
