import { Alert, Button, Chip, Link, Stack, Icon } from '@/ui';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/api/errors';
import { usersApi } from '@/api/users';
import { EmptyState } from '@/components/EmptyState';
import { LoadingState } from '@/components/LoadingState';
import { useNotify } from '@/components/Notifier';
import { formatCount, formatMonthYear } from '@/utils/format';
import { usePreferences } from '@/features/preferences/PreferencesProvider';

const LEVEL_COLORS = {
  NONE: 'var(--ad-sunken)',
  FIRST_QUARTILE: '#9be9a8',
  SECOND_QUARTILE: '#40c463',
  THIRD_QUARTILE: '#30a14e',
  FOURTH_QUARTILE: '#216e39',
};

export function GitHubShowcase({ username, isMe = false }) {
  const { t } = useTranslation();
  const { language } = usePreferences();
  const notify = useNotify();
  const client = useQueryClient();
  const [year, setYear] = useState(undefined);
  const [managingRepos, setManagingRepos] = useState(false);

  const query = useQuery({
    queryKey: ['github', username, year ?? 'current'],
    queryFn: () => usersApi.githubShowcase(username, year),
    staleTime: 5 * 60_000,
  });

  const sync = useMutation({
    mutationFn: () => usersApi.syncGitHub(),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['github', username] });
      notify(t('arabdev2.githubSynced'));
    },
    onError: (err) => notify(errorMessage(err, t), 'error'),
  });

  const updatePrefs = useMutation({
    mutationFn: (payload) => usersApi.updateGitHubPreferences(payload),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['github', username] });
      notify(t('common.saved'));
    },
    onError: (err) => notify(errorMessage(err, t), 'error'),
  });

  if (query.isPending) return <LoadingState minHeight={180} />;
  if (query.isError) return <Alert severity="warning">{t('arabdev2.githubUnavailable')}</Alert>;

  const data = query.data;
  if (!data) {
    return (
      <EmptyState
        icon={<Icon name="github" />}
        title={t('arabdev2.githubEmptyTitle')}
        description={isMe ? t('arabdev2.githubEmptyMe') : undefined}
        action={isMe ? { label: t('arabdev2.connectedAccounts'), to: '/settings/connected-accounts' } : undefined}
      />
    );
  }

  const toggleRepo = (repoName) => {
    const current = new Set(data.selected_repos ?? []);
    if (current.has(repoName)) current.delete(repoName);
    else if (current.size < 12) current.add(repoName);
    updatePrefs.mutate({ selected_repos: [...current] });
  };

  return (
    <Stack spacing={3} className="u-p-16 u-sm-p-24">
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        className="u-align-items-flex-start u-justify-content-space-between u-p-16 u-border-1 u-border-color-border u-border-radius-4"
      >
        <Stack direction="row" spacing={1.5} className="u-align-items-center u-min-width-0">
          <Icon name="github" fontSize="large" />
          <div className="u-min-width-0">
            <Link href={data.profile_url} target="_blank" rel="noopener noreferrer" dir="ltr" className="ad-h5">
              @{data.username}
            </Link>
            {data.bio && (
              <p className="ad-body2 u-mt-4" dir="auto" data-color="text.secondary">
                {data.bio}
              </p>
            )}
            <p className="ad-caption u-mt-4" data-color="text.secondary">
              {t('arabdev2.githubStats', {
                repos: formatCount(data.public_repos_count, language),
                followers: formatCount(data.followers_count, language),
              })}
            </p>
          </div>
        </Stack>
        {isMe && (
          <Stack direction="row" spacing={1} className="u-flex-wrap-wrap">
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              loading={sync.isPending}
              startIcon={<Icon name="refresh" />}
              onClick={() => sync.mutate()}
            >
              {t('arabdev2.syncGitHub')}
            </Button>
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              onClick={() => setManagingRepos((prev) => !prev)}
            >
              {t('arabdev2.selectRepos')}
            </Button>
          </Stack>
        )}
      </Stack>

      {data.contributions && data.contributions.weeks?.length > 0 && (
        <section aria-label={t('arabdev2.contributions')}>
          <Stack direction="row" className="u-align-items-center u-justify-content-space-between u-mb-8 u-flex-wrap-wrap u-gap-8">
            <h2 className="ad-h5">
              {t('arabdev2.contributionsTotal', {
                count: formatCount(data.contributions.total_contributions, language),
                year: data.contributions.year,
              })}
            </h2>
            <Stack direction="row" spacing={0.5}>
              {(data.available_years ?? []).map((yr) => (
                <Button
                  key={yr}
                  size="small"
                  variant={(year ?? data.contributions.year) === yr ? 'contained' : 'outlined'}
                  color="inherit"
                  onClick={() => setYear(yr)}
                >
                  {yr}
                </Button>
              ))}
            </Stack>
          </Stack>
          <div
            dir="ltr"
            style={{
              overflowX: 'auto',
              padding: 12,
              border: '1px solid var(--ad-border)',
              borderRadius: 4,
              background: 'var(--ad-paper)',
            }}
          >
            <div style={{ display: 'flex', gap: 3 }}>
              {data.contributions.weeks.map((week, wi) => (
                <div key={wi} style={{ display: 'grid', gridTemplateRows: 'repeat(7, 10px)', gap: 3 }}>
                  {week.contributionDays.map((day) => (
                    <span
                      key={day.date}
                      title={`${day.date}: ${day.contributionCount}`}
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: 2,
                        display: 'block',
                        backgroundColor: LEVEL_COLORS[day.contributionLevel] ?? day.color ?? 'var(--ad-sunken)',
                      }}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {isMe && managingRepos && (data.all_repos?.length ?? 0) > 0 && (
        <section className="u-p-16 u-border-1 u-border-color-border u-border-radius-4">
          <p className="ad-body2 u-font-weight-700 u-mb-8">{t('arabdev2.selectReposHelp')}</p>
          <Stack direction="row" className="u-flex-wrap-wrap u-gap-8">
            {data.all_repos.map((repo) => {
              const selected = (data.selected_repos ?? []).includes(repo.name);
              return (
                <Chip
                  key={repo.name}
                  label={repo.name}
                  clickable
                  color={selected ? 'primary' : 'default'}
                  variant={selected ? 'filled' : 'outlined'}
                  onClick={() => toggleRepo(repo.name)}
                />
              );
            })}
          </Stack>
        </section>
      )}

      {data.repos.length > 0 && (
        <section aria-label={t('arabdev2.repositories')}>
          <h2 className="ad-h5 u-mb-12">{t('arabdev2.repositories')}</h2>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))',
              gap: 12,
            }}
          >
            {data.repos.map((repo) => (
              <div
                key={repo.name}
                className="u-p-16 u-border-1 u-border-color-border u-border-radius-4"
                style={{ background: 'var(--ad-paper)' }}
              >
                <Stack direction="row" spacing={1} className="u-align-items-center u-justify-content-space-between">
                  <Link href={repo.html_url} target="_blank" rel="noopener noreferrer" dir="ltr" className="ad-body1 u-font-weight-700">
                    <Icon name="code-fork" style={{ marginInlineEnd: 6 }} />
                    {repo.name}
                  </Link>
                  {repo.pinned && <Chip size="small" label={t('arabdev2.pinned')} variant="outlined" />}
                </Stack>
                {repo.description && (
                  <p className="ad-body2 u-mt-6" dir="auto" data-color="text.secondary">
                    {repo.description}
                  </p>
                )}
                <Stack direction="row" spacing={1.5} className="u-mt-12 u-flex-wrap-wrap u-color-muted ad-caption">
                  {repo.language && <span dir="ltr">{repo.language}</span>}
                  <span>
                    <Icon name="star-o" /> {formatCount(repo.stargazers_count, language)}
                  </span>
                  <span>
                    <Icon name="code-fork" /> {formatCount(repo.forks_count, language)}
                  </span>
                  {repo.updated_at && <span>{formatMonthYear(repo.updated_at, language)}</span>}
                </Stack>
              </div>
            ))}
          </div>
        </section>
      )}
    </Stack>
  );
}
