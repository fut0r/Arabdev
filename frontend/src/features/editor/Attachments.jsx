import { Alert, ButtonBase, IconButton, InputAdornment, LinearProgress, TextField, Tooltip, Icon } from '@/ui';
import { TagField } from './TagField';

import { useQuery } from '@tanstack/react-query';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/api/errors';
import { discoveryApi, mediaApi } from '@/api/misc';
import { queryKeys } from '@/api/queryKeys';
export const MAX_TAGS = 5;
function normalizeTag(tag) {
  return tag.trim().replace(/^#+/, '').replace(/\s+/g, '-').slice(0, 30);
}
export function TagInput({ value, onChange }) {
  const { data: popular } = useQuery({
    queryKey: queryKeys.popularTags,
    queryFn: () => discoveryApi.popularTags(20),
    staleTime: 5 * 60_000,
  });
  const { data: interests } = useQuery({
    queryKey: queryKeys.interests,
    queryFn: discoveryApi.interests,
    staleTime: Infinity,
  });
  const options = useMemo(() => {
    const all = new Set([...(popular ?? []).map((tag) => tag.slug), ...(interests ?? []).map((i) => i.slug)]);
    return [...all];
  }, [popular, interests]);
  const update = (tags) => {
    const unique = [];
    for (const raw of tags.flatMap((tag) => tag.split(','))) {
      const tag = normalizeTag(raw);
      if (tag && !unique.some((existing) => existing.toLowerCase() === tag.toLowerCase())) unique.push(tag);
    }
    onChange(unique.slice(0, MAX_TAGS));
  };
  return <TagField value={value} options={options} onChange={update} limit={MAX_TAGS} />;
}
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
export function ImageAttachment({ image, onChange, onUploaded }) {
  const { t } = useTranslation();
  const inputRef = useRef(null);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState(null);
  const onFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError(null);
    if (!ACCEPTED.includes(file.type)) return setError(t('errors.file_type_not_allowed'));
    if (file.size > 5 * 1024 * 1024) return setError(t('errors.file_too_large'));
    setProgress(0);
    try {
      const media = await mediaApi.upload(file, setProgress);
      onUploaded?.(media.id);
      onChange({ id: media.id, url: media.url, width: media.width, height: media.height });
    } catch (uploadError) {
      setError(errorMessage(uploadError, t));
    } finally {
      setProgress(null);
    }
  };
  return (
    <div>
      <input ref={inputRef} type="file" accept={ACCEPTED.join(',')} hidden onChange={(event) => void onFile(event)} />
      {image ? (
        <div className="u-position-relative u-border-radius-4 u-overflow-hidden u-border-1 u-border-color-border">
          <img
            src={image.url}
            alt={t('post.attachedImage')}
            className="u-display-block u-width-100pct u-max-height-280 u-object-fit-cover"
          />
          <Tooltip title={t('editor.removeImage')}>
            <IconButton
              onClick={() => onChange(null)}
              aria-label={t('editor.removeImage')}
              size="small"
              className="u-position-absolute u-top-8 u-right-8 u-color--fff"
              style={{ backgroundColor: 'rgba(0,0,0,0.6)' }}
            >
              <Icon name="times" fontSize="small" />
            </IconButton>
          </Tooltip>
        </div>
      ) : (
        <ButtonBase
          onClick={() => inputRef.current?.click()}
          disabled={progress !== null}
          className="u-width-100pct u-py-20 u-px-16 u-gap-12 u-justify-content-flex-start u-border-radius-4 u-border-1px-dashed u-border-color-strong u-color-muted u-text-align-start"
        >
          <Icon name="picture-o" />
          <div>
            <p className="ad-body1 u-font-weight-700" data-color="text.primary">
              {progress !== null ? t('editor.uploading') : t('editor.addImage')}
            </p>
            <span className="ad-caption">{t('editor.imageHelp')}</span>
          </div>
        </ButtonBase>
      )}
      {progress !== null && (
        <LinearProgress variant="determinate" value={progress} className="u-mt-8 u-border-radius-4" />
      )}
      {error && (
        <Alert severity="error" className="u-mt-8">
          {error}
        </Alert>
      )}
    </div>
  );
}
export function LinkAttachment({ value, onChange, error }) {
  const { t } = useTranslation();
  return (
    <TextField
      label={t('editor.attachLink')}
      placeholder="https://github.com/…"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      fullWidth
      error={Boolean(error)}
      helperText={error ?? t('editor.attachLinkHelp')}
      slotProps={{
        htmlInput: { dir: 'ltr', inputMode: 'url', maxLength: 500 },
        input: {
          startAdornment: (
            <InputAdornment position="start">
              <Icon name="link" fontSize="small" />
            </InputAdornment>
          ),
        },
      }}
    />
  );
}
export function isValidLink(value) {
  if (!value.trim()) return true;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}
