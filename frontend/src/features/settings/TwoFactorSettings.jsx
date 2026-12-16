import { Alert, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Icon } from '@/ui';

import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/api/errors';
import { usersApi } from '@/api/users';
import { useNotify } from '@/components/Notifier';
import { useAuth, useCurrentUser } from '@/features/auth/AuthProvider';
import { PasswordField } from '@/features/auth/PasswordField';
/** "ABCD EFGH ..." is far easier to type into a phone than one long run of letters. */
function grouped(secret) {
  return secret.match(/.{1,4}/g)?.join(' ') ?? secret;
}
function RecoveryCodes({ codes }) {
  const { t } = useTranslation();
  const notify = useNotify();
  const text = codes.join('\n');
  const download = () => {
    const url = URL.createObjectURL(new Blob([`ArabDev recovery codes\n\n${text}\n`], { type: 'text/plain' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'arabdev-recovery-codes.txt';
    link.click();
    URL.revokeObjectURL(url);
  };
  return (
    <Stack spacing={2}>
      <Alert severity="warning">{t('twoFactor.codesWarning')}</Alert>
      <ol
        dir="ltr"
        className="u-m-0 u-p-16 u-display-grid u-gap-8 u-list-style-position-inside u-font-size-1rem u-bgcolor-sunken u-border-radius-4"
        style={{
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
        }}
      >
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ol>
      <Stack direction="row" spacing={1}>
        <Button
          startIcon={<Icon name="files-o" />}
          onClick={() =>
            void navigator.clipboard.writeText(text).then(
              () => notify(t('twoFactor.copied')),
              () => undefined,
            )
          }
        >
          {t('twoFactor.copy')}
        </Button>
        <Button startIcon={<Icon name="download" />} onClick={download}>
          {t('twoFactor.download')}
        </Button>
      </Stack>
    </Stack>
  );
}
/**
 * Two-step sign-in with an authenticator app: set it up (password, scan, first code), see the
 * recovery codes once, make new ones, or turn it off.
 */
export function TwoFactorSettings() {
  const { t } = useTranslation();
  const user = useCurrentUser();
  const { setUser } = useAuth();
  const notify = useNotify();
  const titleId = useId();
  const [step, setStep] = useState({ name: 'closed' });
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState(null);
  const [pending, setPending] = useState(false);
  const close = () => {
    setStep({ name: 'closed' });
    setPassword('');
    setCode('');
    setError(null);
  };
  const run = async (action) => {
    setPending(true);
    setError(null);
    try {
      await action();
    } catch (failure) {
      setError(errorMessage(failure, t));
    } finally {
      setPending(false);
    }
  };
  const refreshMe = async () => setUser(await usersApi.me());
  const submitPassword = (next) =>
    run(async () => {
      if (next === 'setup') {
        setStep({ name: 'scan', setup: await usersApi.twoFactorSetup(password) });
      } else {
        setStep({ name: 'codes', codes: await usersApi.newRecoveryCodes(password) });
        await refreshMe();
      }
      setPassword('');
    });
  const turnOn = () =>
    run(async () => {
      const codes = await usersApi.twoFactorEnable(code);
      setCode('');
      setStep({ name: 'codes', codes });
      await refreshMe();
      notify(t('twoFactor.enabled'));
    });
  const turnOff = () =>
    run(async () => {
      await usersApi.twoFactorDisable(password, code);
      await refreshMe();
      close();
      notify(t('twoFactor.disabled'));
    });
  const digits = (value) => value.replace(/\D/g, '').slice(0, 6);
  return (
    <>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} className="u-sm-align-items-center u-py-10">
        <div className="u-flex-1">
          <Stack direction="row" spacing={1} className="u-align-items-center">
            <p className="ad-body1 u-font-weight-500">{t('twoFactor.title')}</p>
            <Chip
              size="small"
              color={user.two_factor_enabled ? 'success' : 'default'}
              label={user.two_factor_enabled ? t('twoFactor.on') : t('twoFactor.off')}
            />
          </Stack>
          <p className="ad-body2" data-color="text.secondary">
            {user.two_factor_enabled
              ? t('twoFactor.codesLeft', { count: user.recovery_codes_left })
              : t('twoFactor.help')}
          </p>
        </div>
        {user.two_factor_enabled ? (
          <Stack direction="row" spacing={1}>
            <Button onClick={() => setStep({ name: 'password', next: 'codes' })}>{t('twoFactor.newCodes')}</Button>
            <Button color="error" onClick={() => setStep({ name: 'disable' })}>
              {t('twoFactor.turnOff')}
            </Button>
          </Stack>
        ) : (
          <Button
            variant="contained"
            startIcon={<Icon name="lock" />}
            onClick={() => setStep({ name: 'password', next: 'setup' })}
          >
            {t('twoFactor.setUp')}
          </Button>
        )}
      </Stack>

      <Dialog
        open={step.name !== 'closed'}
        onClose={pending || step.name === 'codes' ? undefined : close}
        aria-labelledby={titleId}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle id={titleId} className="u-font-family-font-heading u-font-weight-600">
          {step.name === 'codes'
            ? t('twoFactor.codesTitle')
            : step.name === 'disable'
              ? t('twoFactor.turnOffTitle')
              : t('twoFactor.title')}
        </DialogTitle>
        <DialogContent>
          {error && (
            <Alert severity="error" className="u-mb-16">
              {error}
            </Alert>
          )}

          {step.name === 'password' && (
            <Stack spacing={2}>
              <p className="ad-body1" data-color="text.secondary">
                {t('twoFactor.passwordFirst')}
              </p>
              <PasswordField
                label={t('settings.currentPassword')}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                autoFocus
                fullWidth
              />
            </Stack>
          )}

          {step.name === 'scan' && (
            <Stack spacing={2} className="u-align-items-center">
              <p className="ad-body1" data-color="text.secondary">
                {t('twoFactor.scan')}
              </p>
              <img
                src={step.setup.qr_code}
                alt={t('twoFactor.qrAlt')}
                width={200}
                height={200}
                className="u-border-radius-4 u-border-1 u-border-color-border u-bgcolor--fff"
              />
              <p data-color="text.secondary" className="ad-body2 u-align-self-stretch">
                {t('twoFactor.cantScan')}
              </p>
              <div
                dir="ltr"
                className="u-align-self-stretch u-p-12 u-text-align-center u-letter-spacing-0-05em u-bgcolor-sunken u-border-radius-4 u-word-break-break-all"
                style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' }}
              >
                {grouped(step.setup.secret)}
              </div>
              <TextField
                label={t('twoFactor.firstCode')}
                value={code}
                onChange={(event) => setCode(digits(event.target.value))}
                fullWidth
                slotProps={{
                  htmlInput: {
                    dir: 'ltr',
                    inputMode: 'numeric',
                    autoComplete: 'one-time-code',
                    style: { textAlign: 'center', fontSize: '1.4rem', letterSpacing: '0.4em', fontWeight: 700 },
                  },
                }}
              />
            </Stack>
          )}

          {step.name === 'codes' && <RecoveryCodes codes={step.codes} />}

          {step.name === 'disable' && (
            <Stack spacing={2}>
              <p className="ad-body1" data-color="text.secondary">
                {t('twoFactor.turnOffHelp')}
              </p>
              <PasswordField
                label={t('settings.currentPassword')}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                fullWidth
              />
              <TextField
                label={t('twoFactor.codeOrRecovery')}
                value={code}
                onChange={(event) => setCode(event.target.value.trim().slice(0, 11))}
                fullWidth
                slotProps={{ htmlInput: { dir: 'ltr', autoComplete: 'one-time-code', autoCapitalize: 'none' } }}
              />
            </Stack>
          )}
        </DialogContent>
        <DialogActions className="u-px-24 u-pb-20">
          {step.name === 'codes' ? (
            <Button variant="contained" onClick={close}>
              {t('twoFactor.saved')}
            </Button>
          ) : (
            <>
              <Button onClick={close} disabled={pending} color="inherit">
                {t('common.cancel')}
              </Button>
              {step.name === 'password' && (
                <Button
                  variant="contained"
                  loading={pending}
                  disabled={!password}
                  onClick={() => void submitPassword(step.next)}
                >
                  {t('common.continue')}
                </Button>
              )}
              {step.name === 'scan' && (
                <Button
                  variant="contained"
                  loading={pending}
                  disabled={code.length !== 6}
                  onClick={() => void turnOn()}
                >
                  {t('twoFactor.turnOn')}
                </Button>
              )}
              {step.name === 'disable' && (
                <Button
                  variant="contained"
                  color="error"
                  loading={pending}
                  disabled={!password || code.length < 6}
                  onClick={() => void turnOff()}
                >
                  {t('twoFactor.turnOff')}
                </Button>
              )}
            </>
          )}
        </DialogActions>
      </Dialog>
    </>
  );
}
