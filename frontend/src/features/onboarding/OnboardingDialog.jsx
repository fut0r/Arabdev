import { Button, Dialog, IconButton, InputAdornment, LinearProgress, Stack, TextField, Icon } from '@/ui';

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { applyFieldErrors, errorMessage } from '@/api/errors';
import { usersApi } from '@/api/users';
import { Logo } from '@/components/Logo';
import { useNotify } from '@/components/Notifier';
import { useAuth, useCurrentUser } from '@/features/auth/AuthProvider';
import { USERNAME_PATTERN, useUsernameAvailability } from '@/features/auth/useUsernameAvailability';
import { AvatarUploader } from '@/features/profile/AvatarUploader';
import { InterestSelector } from '@/features/profile/InterestSelector';
import { RecommendedDevelopers } from '@/features/users/RecommendedDevelopers';
import { useIsMobile } from '@/hooks';
import { HOME_PATH } from '@/site';
const STEPS = 4;
const PROFILE_FORM_ID = 'onboarding-profile';
function StepHeading({ title, body }) {
  return (
    <div className="u-mb-24">
      <h2 id="onboarding-step-title" className="ad-h3 u-mb-6">
        {title}
      </h2>
      <p className="ad-body1" data-color="text.secondary">
        {body}
      </p>
    </div>
  );
}
function ProfileStep({ onDone }) {
  const { t } = useTranslation();
  const user = useCurrentUser();
  const { setUser } = useAuth();
  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors },
  } = useForm({
    defaultValues: { username: user.username, display_name: user.display_name, bio: user.bio ?? '' },
  });
  const availability = useUsernameAvailability(watch('username'), user.username);
  const taken = availability.result && !availability.result.available;
  const bio = watch('bio');
  const onSubmit = handleSubmit(async (values) => {
    if (taken) return;
    try {
      let me = user;
      const username = values.username.trim().toLowerCase();
      if (username !== user.username) me = await usersApi.updateUsername(username);
      me = await usersApi.updateProfile({
        display_name: values.display_name.trim(),
        bio: values.bio.trim() || null,
        location: me.location,
        website: me.website,
      });
      setUser(me);
      onDone();
    } catch (error) {
      if (!applyFieldErrors(error, setError, t, ['username', 'display_name', 'bio'])) {
        setError('display_name', { type: 'server', message: errorMessage(error, t) });
      }
    }
  });
  return (
    <form id={PROFILE_FORM_ID} noValidate onSubmit={onSubmit}>
      <Stack spacing={2.5}>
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
                : t('register.usernameHelp'))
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
          label={`${t('editProfile.bio')} (${t('common.optional')})`}
          placeholder={t('editProfile.bioPlaceholder')}
          fullWidth
          multiline
          minRows={3}
          error={Boolean(errors.bio)}
          helperText={errors.bio?.message ?? t('common.characters', { count: bio.length, max: 280 })}
          slotProps={{ htmlInput: { maxLength: 280 } }}
          {...register('bio')}
        />
      </Stack>
    </form>
  );
}
/** First-login setup: photo → name → interests → people to follow. Every step can be skipped. */
export function OnboardingDialog() {
  const { t } = useTranslation();
  const user = useCurrentUser();
  const { setUser } = useAuth();
  const queryClient = useQueryClient();
  const notify = useNotify();
  const navigate = useNavigate();
  const fullScreen = useIsMobile();
  const [step, setStep] = useState(1);
  const [interests, setInterests] = useState(() => user.interests.map((i) => i.id));
  const [savingInterests, setSavingInterests] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [followed, setFollowed] = useState(0);
  const finish = async () => {
    setFinishing(true);
    try {
      const me = await usersApi.completeOnboarding();
      void queryClient.invalidateQueries({ queryKey: ['feed'] });
      setUser(me);
      navigate(HOME_PATH);
    } catch (error) {
      notify(errorMessage(error, t), 'error');
      setFinishing(false);
    }
  };
  const saveInterests = async () => {
    const current = user.interests
      .map((i) => i.id)
      .sort()
      .join(',');
    if (current !== [...interests].sort().join(',')) {
      setSavingInterests(true);
      try {
        setUser(await usersApi.updateInterests(interests));
        await queryClient.invalidateQueries({ queryKey: ['recommended'] });
      } catch (error) {
        notify(errorMessage(error, t), 'error');
        setSavingInterests(false);
        return;
      }
      setSavingInterests(false);
    }
    setStep(4);
  };
  const next = () => {
    if (step === 3) void saveInterests();
    else if (step === 4) void finish();
    else setStep(step + 1);
  };
  return (
    <Dialog open fullScreen={fullScreen} maxWidth="md" fullWidth aria-labelledby="onboarding-step-title">
      <div className="u-px-20 u-sm-px-32 u-pt-20 u-pb-16">
        <Stack direction="row" className="u-align-items-center u-justify-content-space-between">
          <Stack direction="row" spacing={2} className="u-align-items-center">
            <Logo size={24} to={null} />
            <p data-color="text.secondary" className="ad-body2 u-font-weight-700">
              {t('onboarding.stepOf', { step, total: STEPS })}
            </p>
          </Stack>
          <IconButton onClick={() => void finish()} aria-label={t('onboarding.finishLater')} disabled={finishing}>
            <Icon name="times" />
          </IconButton>
        </Stack>
        <LinearProgress
          variant="determinate"
          value={(step / STEPS) * 100}
          className="u-mt-16 u-height-4 u-border-radius-4"
          aria-label={t('onboarding.stepOf', { step, total: STEPS })}
        />
      </div>

      <div className="u-flex-1 u-overflow-y-auto u-px-20 u-sm-px-32 u-py-16">
        {step === 1 && (
          <>
            <StepHeading title={t('onboarding.photoTitle')} body={t('onboarding.photoBody')} />
            <div className="u-py-16 u-sm-py-32">
              <AvatarUploader size={144} layout="column" />
            </div>
          </>
        )}
        {step === 2 && (
          <>
            <StepHeading title={t('onboarding.profileTitle')} body={t('onboarding.profileBody')} />
            <div className="u-max-width-520">
              <ProfileStep onDone={() => setStep(3)} />
            </div>
          </>
        )}
        {step === 3 && (
          <>
            <StepHeading title={t('onboarding.interestsTitle')} body={t('onboarding.interestsBody')} />
            <InterestSelector value={interests} onChange={setInterests} />
            <p data-color="text.secondary" className="ad-body2 u-mt-20" aria-live="polite">
              {t('onboarding.interestsSelected', { count: interests.length })}
              {interests.length < 3 && ` · ${t('onboarding.interestsHint')}`}
            </p>
          </>
        )}
        {step === 4 && (
          <>
            <StepHeading title={t('onboarding.peopleTitle')} body={t('onboarding.peopleBody')} />
            <div className="u-border-1 u-border-color-border u-border-radius-4 u-overflow-hidden u-mx-neg-8 u-sm-mx-0">
              <RecommendedDevelopers
                limit={8}
                onFollowChange={(following) => setFollowed((n) => n + (following ? 1 : -1))}
              />
            </div>
          </>
        )}
      </div>

      <Stack
        direction="row"
        className="u-align-items-center u-justify-content-space-between u-px-20 u-sm-px-32 u-py-16 u-border-top-1 u-border-color-border"
      >
        <div>
          {step > 1 && (
            <Button color="inherit" onClick={() => setStep(step - 1)}>
              {t('common.back')}
            </Button>
          )}
        </div>
        <Stack direction="row" spacing={1} className="u-align-items-center">
          {step === 4 && followed > 0 && (
            <p data-color="text.secondary" className="ad-body2 u-display-none u-sm-display-block">
              {t('onboarding.followingCount', { count: followed })}
            </p>
          )}
          {step < 4 && (
            <Button color="inherit" onClick={() => setStep(step + 1)}>
              {t('common.skip')}
            </Button>
          )}
          {step === 2 ? (
            <Button type="submit" form={PROFILE_FORM_ID} variant="contained">
              {t('common.next')}
            </Button>
          ) : (
            <Button variant="contained" onClick={next} loading={savingInterests || finishing}>
              {step === 4 ? t('onboarding.finish') : t('common.next')}
            </Button>
          )}
        </Stack>
      </Stack>
    </Dialog>
  );
}
