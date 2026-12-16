import { Stack, Switch } from '@/ui';

import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/api/errors';
import { usersApi } from '@/api/users';
import { useNotify } from '@/components/Notifier';
import { useAuth, useCurrentUser } from '@/features/auth/AuthProvider';
export function SettingsGroup({ title, description, children }) {
  return (
    <section className="u-py-24">
      <h2 className="ad-h5">{title}</h2>
      {description && (
        <p data-color="text.secondary" className="ad-body2 u-mt-4">
          {description}
        </p>
      )}
      <div className="u-mt-16">{children}</div>
    </section>
  );
}
/** Settings toggles save immediately and roll back if the server refuses. */
export function useSettingsUpdater() {
  const { t } = useTranslation();
  const user = useCurrentUser();
  const { setUser } = useAuth();
  const notify = useNotify();
  return async (patch) => {
    const previous = user;
    setUser({ ...user, settings: { ...user.settings, ...patch } });
    try {
      const settings = await usersApi.updateSettings(patch);
      setUser({ ...user, settings });
      notify(t('settings.updated'));
    } catch (error) {
      setUser(previous);
      notify(errorMessage(error, t), 'error');
    }
  };
}
export function SettingSwitch({ label, help, checked, onChange }) {
  return (
    <Stack direction="row" spacing={2} className="u-align-items-center u-justify-content-space-between u-py-10">
      <div>
        <span className="ad-body1 u-font-weight-500">{label}</span>
        {help && (
          <p className="ad-body2" data-color="text.secondary">
            {help}
          </p>
        )}
      </div>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    </Stack>
  );
}
