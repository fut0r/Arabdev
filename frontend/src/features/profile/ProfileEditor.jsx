import { Checkbox, FormControlLabel, InputAdornment, Button, Chip, Divider, MenuItem, Stack, TextField, Icon } from '@/ui';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { applyFieldErrors, errorMessage } from '@/api/errors';
import { usersApi } from '@/api/users';
import { useNotify } from '@/components/Notifier';
import { useAuth, useCurrentUser } from '@/features/auth/AuthProvider';
import { USERNAME_PATTERN, useUsernameAvailability } from '@/features/auth/useUsernameAvailability';
import { AvatarUploader } from './AvatarUploader';
import { InterestSelector } from './InterestSelector';
import { BANNER_PRESETS, ProfileBanner } from './ProfileBanner';

const FIELDS = ['username', 'display_name', 'bio', 'location', 'website', 'github_url', 'linkedin_url', 'twitter_url'];
const PRESET_KEYS = Object.keys(BANNER_PRESETS);
const AVAILABILITY_KEYS = ['open_to_work', 'freelance', 'open_source', 'mentoring', 'busy'];
const DEFAULT_PRIVACY = {
  show_location: true,
  show_social_links: true,
  show_github: true,
  show_availability: true,
};

function sameList(a, b) {
  return [...(a ?? [])].sort().join(',') === [...(b ?? [])].sort().join(',');
}

/** Picture, banner, identity, bio, social links, skills, privacy, pinned posts and interests. */
export function ProfileEditor() {
  const { t } = useTranslation();
  const user = useCurrentUser();
  const { setUser } = useAuth();
  const notify = useNotify();
  const queryClient = useQueryClient();
  const bannerInput = useRef(null);

  const [interests, setInterests] = useState(() => user.interests.map((interest) => interest.id));
  const [skills, setSkills] = useState(() => user.skills ?? []);
  const [pinnedIds, setPinnedIds] = useState(() => user.pinned_post_ids ?? []);
  const [privacy, setPrivacy] = useState(() => ({ ...DEFAULT_PRIVACY, ...(user.privacy_settings ?? {}) }));
  const [bannerPreset, setBannerPreset] = useState(user.banner_preset ?? null);
  const [bannerColor, setBannerColor] = useState(user.banner_color ?? '');
  const [uploadingBanner, setUploadingBanner] = useState(false);

  const availableSkillsQuery = useQuery({
    queryKey: ['allowed-skills'],
    queryFn: usersApi.skills,
    staleTime: 60 * 60_000,
  });
  const myPostsQuery = useQuery({
    queryKey: ['my-posts-for-pin', user.username],
    queryFn: () => usersApi.posts(user.username, 1),
    staleTime: 60_000,
  });

  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors, isSubmitting, isDirty },
    reset,
  } = useForm({
    defaultValues: {
      username: user.username,
      display_name: user.display_name,
      bio: user.bio ?? '',
      location: user.location ?? '',
      website: user.website ?? '',
      github_url: user.github_url ?? '',
      linkedin_url: user.linkedin_url ?? '',
      twitter_url: user.twitter_url ?? '',
      availability: user.availability ?? '',
    },
  });

  const availability = useUsernameAvailability(watch('username'), user.username);
  const taken = availability.result && !availability.result.available;
  const bio = watch('bio');
  const interestsChanged = !sameList(
    interests,
    user.interests.map((i) => i.id),
  );
  const skillsChanged = !sameList(skills, user.skills ?? []);
  const pinnedChanged = !sameList(pinnedIds, user.pinned_post_ids ?? []);
  const basePrivacy = { ...DEFAULT_PRIVACY, ...(user.privacy_settings ?? {}) };
  const privacyChanged = Object.keys(DEFAULT_PRIVACY).some((k) => privacy[k] !== basePrivacy[k]);
  const bannerChanged =
    (bannerPreset ?? null) !== (user.banner_preset ?? null) ||
    (bannerColor || null) !== (user.banner_color ?? null);

  const toggleSkill = (slug) => {
    setSkills((prev) => {
      if (prev.includes(slug)) return prev.filter((item) => item !== slug);
      if (prev.length >= 15) return prev;
      return [...prev, slug];
    });
  };
  const togglePin = (postId) => {
    setPinnedIds((prev) => {
      if (prev.includes(postId)) return prev.filter((id) => id !== postId);
      if (prev.length >= 4) return prev;
      return [...prev, postId];
    });
  };

  const handleBannerUpload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploadingBanner(true);
    try {
      const updated = await usersApi.uploadBanner(file);
      setUser(updated);
      setBannerPreset(null);
      setBannerColor('');
      void queryClient.invalidateQueries({ queryKey: ['profile'] });
      notify(t('editProfile.saved'));
    } catch (error) {
      notify(errorMessage(error, t), 'error');
    } finally {
      setUploadingBanner(false);
    }
  };

  const handleBannerRemove = async () => {
    setUploadingBanner(true);
    try {
      const updated = await usersApi.removeBanner();
      setUser(updated);
      void queryClient.invalidateQueries({ queryKey: ['profile'] });
      notify(t('common.saved'));
    } catch (error) {
      notify(errorMessage(error, t), 'error');
    } finally {
      setUploadingBanner(false);
    }
  };

  const onSubmit = handleSubmit(async (values) => {
    if (taken) return;
    try {
      let me = user;
      const username = values.username.trim().toLowerCase();
      if (username !== user.username) me = await usersApi.updateUsername(username);
      me = await usersApi.updateProfile({
        display_name: values.display_name.trim(),
        bio: values.bio.trim() || null,
        location: values.location.trim() || null,
        website: values.website.trim() || null,
        github_url: values.github_url.trim() || null,
        linkedin_url: values.linkedin_url.trim() || null,
        twitter_url: values.twitter_url.trim() || null,
        availability: values.availability || null,
        skills,
        banner_preset: bannerPreset,
        banner_color: bannerColor || null,
        pinned_post_ids: pinnedIds,
        privacy_settings: privacy,
      });
      if (interestsChanged) me = await usersApi.updateInterests(interests);
      setUser(me);
      reset({
        username: me.username,
        display_name: me.display_name,
        bio: me.bio ?? '',
        location: me.location ?? '',
        website: me.website ?? '',
        github_url: me.github_url ?? '',
        linkedin_url: me.linkedin_url ?? '',
        twitter_url: me.twitter_url ?? '',
        availability: me.availability ?? '',
      });
      void queryClient.invalidateQueries({ queryKey: ['profile'] });
      void queryClient.invalidateQueries({ queryKey: ['pinned-posts'] });
      void queryClient.invalidateQueries({ queryKey: ['recommended'] });
      notify(t('editProfile.saved'));
    } catch (error) {
      if (!applyFieldErrors(error, setError, t, FIELDS)) notify(errorMessage(error, t), 'error');
    }
  });

  return (
    <Stack spacing={4}>
      <section aria-labelledby="photo-heading">
        <h2 id="photo-heading" className="ad-h5 u-mb-16">
          {t('editProfile.photo')}
        </h2>
        <AvatarUploader size={112} />
      </section>

      <Divider />

      <section aria-labelledby="banner-heading">
        <h2 id="banner-heading" className="ad-h5 u-mb-12">
          {t('arabdev2.profileBanner')}
        </h2>
        <div className="u-border-1 u-border-color-border u-border-radius-4 u-overflow-hidden u-mb-12">
          <ProfileBanner
            bannerUrl={!bannerPreset && !bannerColor ? user.banner_url : null}
            bannerPreset={bannerPreset}
            bannerColor={bannerColor || null}
          />
          {!user.banner_url && !bannerPreset && !bannerColor && (
            <div className="u-p-24 u-text-align-center ad-body2" data-color="text.secondary">
              {t('arabdev2.bannerDefault')}
            </div>
          )}
        </div>
        <Stack direction="row" className="u-flex-wrap-wrap u-gap-8 u-mb-12">
          <input ref={bannerInput} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={handleBannerUpload} />
          <Button
            variant="outlined"
            color="inherit"
            size="small"
            loading={uploadingBanner}
            startIcon={<Icon name="upload" />}
            onClick={() => bannerInput.current?.click()}
          >
            {t('arabdev2.uploadBanner')}
          </Button>
          {user.banner_url && (
            <Button variant="outlined" color="error" size="small" disabled={uploadingBanner} onClick={handleBannerRemove}>
              {t('common.remove')}
            </Button>
          )}
        </Stack>
        <p className="ad-caption u-mb-8" data-color="text.secondary">
          {t('arabdev2.bannerPresets')}
        </p>
        <Stack direction="row" className="u-flex-wrap-wrap u-gap-8 u-align-items-center">
          <Chip
            label={t('arabdev2.bannerNone')}
            size="small"
            clickable
            variant={!bannerPreset && !bannerColor ? 'filled' : 'outlined'}
            onClick={() => {
              setBannerPreset(null);
              setBannerColor('');
            }}
          />
          {PRESET_KEYS.map((preset) => (
            <Chip
              key={preset}
              label={preset}
              size="small"
              clickable
              color={bannerPreset === preset ? 'primary' : 'default'}
              variant={bannerPreset === preset ? 'filled' : 'outlined'}
              onClick={() => {
                setBannerPreset(preset);
                setBannerColor('');
              }}
            />
          ))}
          <label className="u-display-flex u-align-items-center u-gap-6 ad-caption">
            <span>{t('arabdev2.solidColor')}</span>
            <input
              type="color"
              value={bannerColor || '#d0152b'}
              onChange={(e) => {
                setBannerPreset(null);
                setBannerColor(e.target.value);
              }}
            />
          </label>
        </Stack>
      </section>

      <Divider />

      <Stack component="form" noValidate onSubmit={onSubmit} spacing={2.5} aria-label={t('editProfile.title')}>
        <TextField
          label={t('editProfile.displayName')}
          fullWidth
          error={Boolean(errors.display_name)}
          helperText={errors.display_name?.message}
          slotProps={{ htmlInput: { maxLength: 50 } }}
          {...register('display_name', {
            required: t('errors.required'),
            validate: (value) => value.trim().length > 0 || t('errors.required'),
          })}
        />
        <TextField
          label={t('editProfile.username')}
          fullWidth
          error={Boolean(errors.username) || Boolean(taken)}
          helperText={
            errors.username?.message ??
            (taken
              ? t('errors.username_taken')
              : availability.result?.available
                ? t('register.usernameAvailable', { username: availability.value })
                : t('settings.usernameHelp'))
          }
          slotProps={{
            htmlInput: { dir: 'ltr', maxLength: 20, autoCapitalize: 'none', spellCheck: false },
            input: { startAdornment: <InputAdornment position="start">@</InputAdornment> },
          }}
          {...register('username', {
            required: t('errors.required'),
            pattern: { value: USERNAME_PATTERN, message: t('errors.username_invalid') },
          })}
        />
        <TextField
          label={t('editProfile.bio')}
          placeholder={t('editProfile.bioPlaceholder')}
          fullWidth
          multiline
          minRows={3}
          error={Boolean(errors.bio)}
          helperText={errors.bio?.message ?? t('common.characters', { count: bio.length, max: 280 })}
          slotProps={{ htmlInput: { maxLength: 280, dir: 'auto' } }}
          {...register('bio')}
        />
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField
            label={t('editProfile.location')}
            fullWidth
            error={Boolean(errors.location)}
            helperText={errors.location?.message}
            slotProps={{ htmlInput: { maxLength: 60 } }}
            {...register('location')}
          />
          <TextField
            label={t('arabdev2.availability')}
            select
            fullWidth
            defaultValue={user.availability ?? ''}
            {...register('availability')}
          >
            <MenuItem value="">{t('arabdev2.availability_none')}</MenuItem>
            {AVAILABILITY_KEYS.map((key) => (
              <MenuItem key={key} value={key}>
                {t(`arabdev2.availability_${key}`)}
              </MenuItem>
            ))}
          </TextField>
        </Stack>

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField
            label={t('editProfile.website')}
            placeholder="https://"
            fullWidth
            error={Boolean(errors.website)}
            helperText={errors.website?.message}
            slotProps={{ htmlInput: { maxLength: 200, dir: 'ltr', inputMode: 'url' } }}
            {...register('website')}
          />
          <TextField
            label="GitHub URL"
            placeholder="https://github.com/username"
            fullWidth
            error={Boolean(errors.github_url)}
            helperText={errors.github_url?.message}
            slotProps={{ htmlInput: { maxLength: 200, dir: 'ltr', inputMode: 'url' } }}
            {...register('github_url')}
          />
        </Stack>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField
            label="LinkedIn URL"
            placeholder="https://linkedin.com/in/username"
            fullWidth
            error={Boolean(errors.linkedin_url)}
            helperText={errors.linkedin_url?.message}
            slotProps={{ htmlInput: { maxLength: 200, dir: 'ltr', inputMode: 'url' } }}
            {...register('linkedin_url')}
          />
          <TextField
            label="Twitter / X URL"
            placeholder="https://x.com/username"
            fullWidth
            error={Boolean(errors.twitter_url)}
            helperText={errors.twitter_url?.message}
            slotProps={{ htmlInput: { maxLength: 200, dir: 'ltr', inputMode: 'url' } }}
            {...register('twitter_url')}
          />
        </Stack>

        <section aria-labelledby="skills-heading">
          <h2 id="skills-heading" className="ad-h5 u-mb-8 u-mt-8">
            {t('arabdev2.skills')} ({skills.length}/15)
          </h2>
          <p className="ad-caption u-mb-12" data-color="text.secondary">
            {t('arabdev2.skillsHelp')}
          </p>
          <Stack direction="row" className="u-flex-wrap-wrap u-gap-6">
            {(availableSkillsQuery.data ?? []).map((slug) => {
              const selected = skills.includes(slug);
              return (
                <Chip
                  key={slug}
                  label={slug}
                  size="small"
                  clickable
                  color={selected ? 'primary' : 'default'}
                  variant={selected ? 'filled' : 'outlined'}
                  onClick={() => toggleSkill(slug)}
                />
              );
            })}
          </Stack>
        </section>

        <section aria-labelledby="interests-heading">
          <h2 id="interests-heading" className="ad-h5 u-mb-12 u-mt-8">
            {t('editProfile.interests')}
          </h2>
          <InterestSelector value={interests} onChange={setInterests} />
        </section>

        {(myPostsQuery.data?.items?.length ?? 0) > 0 && (
          <section aria-labelledby="pinned-heading">
            <h2 id="pinned-heading" className="ad-h5 u-mb-8 u-mt-8">
              {t('arabdev2.pinnedPosts')} ({pinnedIds.length}/4)
            </h2>
            <p className="ad-caption u-mb-12" data-color="text.secondary">
              {t('arabdev2.pinnedPostsHelp')}
            </p>
            <Stack direction="row" className="u-flex-wrap-wrap u-gap-6">
              {myPostsQuery.data.items
                .filter((p) => p.author.id === user.id && !p.under_review)
                .slice(0, 20)
                .map((p) => {
                  const selected = pinnedIds.includes(p.id);
                  return (
                    <Chip
                      key={p.id}
                      label={p.title || `#${p.public_id || p.id}`}
                      size="small"
                      clickable
                      color={selected ? 'primary' : 'default'}
                      variant={selected ? 'filled' : 'outlined'}
                      onClick={() => togglePin(p.id)}
                    />
                  );
                })}
            </Stack>
          </section>
        )}

        <section aria-labelledby="privacy-heading">
          <h2 id="privacy-heading" className="ad-h5 u-mb-8 u-mt-8">
            {t('arabdev2.profilePrivacy')}
          </h2>
          <Stack spacing={0.5}>
            {Object.keys(DEFAULT_PRIVACY).map((key) => (
              <FormControlLabel
                key={key}
                control={
                  <Checkbox
                    checked={Boolean(privacy[key])}
                    onChange={(_, checked) => setPrivacy((prev) => ({ ...prev, [key]: checked }))}
                  />
                }
                label={t(`arabdev2.privacy_${key}`)}
              />
            ))}
          </Stack>
        </section>

        <Stack direction="row" className="u-justify-content-flex-end">
          <Button
            type="submit"
            variant="contained"
            size="large"
            loading={isSubmitting}
            disabled={!isDirty && !interestsChanged && !skillsChanged && !bannerChanged && !pinnedChanged && !privacyChanged}
          >
            {t('common.save')}
          </Button>
        </Stack>
      </Stack>
    </Stack>
  );
}
