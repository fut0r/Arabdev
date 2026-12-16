import { Alert, Button, CircularProgress, Stack, Icon } from '@/ui';

import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/api/errors';
import { usersApi } from '@/api/users';
import { UserAvatar } from '@/components/common';
import { useNotify } from '@/components/Notifier';
import { useAuth, useCurrentUser } from '@/features/auth/AuthProvider';
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_BYTES = 5 * 1024 * 1024;
/**
 * Upload, preview, replace and remove the profile picture. The preview shows instantly
 * from the local file; the server validates and re-encodes it.
 */
export function AvatarUploader({ size = 128, layout = 'row' }) {
  const { t } = useTranslation();
  const user = useCurrentUser();
  const { setUser } = useAuth();
  const notify = useNotify();
  const inputId = useId();
  const inputRef = useRef(null);
  const [preview, setPreview] = useState(null);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState(null);
  const [removing, setRemoving] = useState(false);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  const onFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError(null);
    if (!ACCEPTED.includes(file.type)) {
      setError(t('errors.file_type_not_allowed'));
      return;
    }
    if (file.size > MAX_BYTES) {
      setError(t('errors.file_too_large'));
      return;
    }
    setPreview(URL.createObjectURL(file));
    setProgress(0);
    try {
      const me = await usersApi.uploadAvatar(file, setProgress);
      setUser(me);
      notify(t('editProfile.photoUpdated'));
    } catch (uploadError) {
      setError(errorMessage(uploadError, t));
    } finally {
      setPreview(null);
      setProgress(null);
    }
  };
  const remove = async () => {
    setRemoving(true);
    setError(null);
    try {
      setUser(await usersApi.removeAvatar());
      notify(t('editProfile.photoRemoved'));
    } catch (removeError) {
      setError(errorMessage(removeError, t));
    } finally {
      setRemoving(false);
    }
  };
  const uploading = progress !== null;
  const src = preview ?? user.avatar_url;
  return (
    <Stack
      direction={layout === 'row' ? { xs: 'column', sm: 'row' } : 'column'}
      spacing={3}
      className="u-align-items-center"
    >
      <div className="u-position-relative u-flex-shrink-0">
        <UserAvatar
          name={user.display_name}
          src={src}
          size={size}
          className="u-border-1 u-border-color-border"
          style={{ opacity: uploading ? 0.6 : 1 }}
        />
        {uploading && (
          <CircularProgress
            variant={progress && progress > 0 ? 'determinate' : 'indeterminate'}
            value={progress ?? 0}
            size={size + 8}
            className="u-position-absolute u-top-neg-4 u-left-neg-4"
            aria-label={t('editor.uploading')}
          />
        )}
      </div>
      <div style={{ textAlign: layout === 'column' ? 'center' : { xs: 'center', sm: 'start' } }}>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={ACCEPTED.join(',')}
          hidden
          onChange={(event) => void onFile(event)}
        />
        <Stack
          direction="row"
          spacing={1}
          style={{ justifyContent: layout === 'column' ? 'center' : { xs: 'center', sm: 'flex-start' } }}
        >
          <Button
            variant="contained"
            startIcon={<Icon name="camera" />}
            onClick={() => inputRef.current?.click()}
            disabled={uploading || removing}
          >
            {user.avatar_url ? t('editProfile.changePhoto') : t('editProfile.uploadPhoto')}
          </Button>
          {user.avatar_url && (
            <Button
              color="inherit"
              startIcon={<Icon name="trash-o" />}
              onClick={() => void remove()}
              loading={removing}
              disabled={uploading}
            >
              {t('editProfile.removePhoto')}
            </Button>
          )}
        </Stack>
        <p data-color="text.secondary" className="ad-caption u-mt-8">
          {t('editProfile.photoHelp')}
        </p>
        {error && (
          <Alert severity="error" className="u-mt-12">
            {error}
          </Alert>
        )}
      </div>
    </Stack>
  );
}
