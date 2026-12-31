import { Alert, Button, Chip, Divider, Stack, Icon } from '@/ui';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink } from 'react-router';
import { errorMessage } from '@/api/errors';
import { moderationApi } from '@/api/moderation';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { LoadingState } from '@/components/LoadingState';
import { useNotify } from '@/components/Notifier';
import { formatFullDate } from '@/utils/format';
import { postPath } from '@/utils/post';
import { usePreferences } from '@/features/preferences/PreferencesProvider';

const SEVERITY_COLOR = {
  low: 'default',
  medium: 'warning',
  high: 'error',
};

export function SecurityCenter() {
  const { t } = useTranslation();
  const { language } = usePreferences();
  const notify = useNotify();
  const client = useQueryClient();
  const [confirm, setConfirm] = useState(null);

  const overview = useQuery({ queryKey: ['admin-security-overview'], queryFn: moderationApi.securityOverview });
  const events = useQuery({ queryKey: ['admin-security-events'], queryFn: () => moderationApi.securityEvents(undefined, 30) });
  const audits = useQuery({ queryKey: ['admin-security-audits'], queryFn: () => moderationApi.auditLogs(30) });

  const refresh = () => {
    void client.invalidateQueries({ queryKey: ['admin-security-overview'] });
    void client.invalidateQueries({ queryKey: ['admin-security-events'] });
    void client.invalidateQueries({ queryKey: ['admin-security-audits'] });
  };

  const userAction = useMutation({
    mutationFn: ({ userId, action, reason, days }) =>
      moderationApi.securityUserAction(userId, { action, reason, days }),
    onSuccess: () => {
      setConfirm(null);
      refresh();
      notify(t('arabdev2.actionApplied'));
    },
    onError: (err) => notify(errorMessage(err, t), 'error'),
  });

  const postAction = useMutation({
    mutationFn: ({ postId, action, reason }) => moderationApi.securityPostAction(postId, { action, reason }),
    onSuccess: () => {
      setConfirm(null);
      refresh();
      notify(t('arabdev2.actionApplied'));
    },
    onError: (err) => notify(errorMessage(err, t), 'error'),
  });

  if (overview.isPending) return <LoadingState minHeight={240} />;
  if (overview.isError) return <Alert severity="error">{errorMessage(overview.error, t)}</Alert>;

  const data = overview.data ?? {
    event_counts_7d: {},
    repeated_domains: [],
    suspicious_posts: [],
    flagged_accounts: [],
  };

  const eventEntries = Object.entries(data.event_counts_7d ?? {});

  return (
    <Stack spacing={3} className="u-p-16 u-sm-p-24">
      <section aria-labelledby="sec-counts-heading">
        <h2 id="sec-counts-heading" className="ad-h5 u-mb-12">
          <Icon name="shield" style={{ marginInlineEnd: 8 }} />
          {t('arabdev2.securityOverview7d')}
        </h2>
        {eventEntries.length === 0 ? (
          <p className="ad-body2" data-color="text.secondary">
            {t('arabdev2.noSecurityEvents')}
          </p>
        ) : (
          <Stack direction="row" className="u-flex-wrap-wrap u-gap-8">
            {eventEntries.map(([type, count]) => (
              <Chip key={type} label={`${type}: ${count}`} variant="outlined" />
            ))}
          </Stack>
        )}
      </section>

      <Divider />

      <section aria-labelledby="sec-domains-heading">
        <h2 id="sec-domains-heading" className="ad-h5 u-mb-12">
          <Icon name="globe" style={{ marginInlineEnd: 8 }} />
          {t('arabdev2.repeatedDomains')}
        </h2>
        {data.repeated_domains.length === 0 ? (
          <p className="ad-body2" data-color="text.secondary">
            {t('arabdev2.noRepeatedDomains')}
          </p>
        ) : (
          <Stack spacing={1}>
            {data.repeated_domains.map((item) => (
              <Stack
                key={item.domain}
                direction="row"
                className="u-p-12 u-border-1 u-border-color-border u-border-radius-4 u-justify-content-space-between u-align-items-center"
              >
                <span dir="ltr" className="u-font-weight-700">
                  {item.domain}
                </span>
                <span className="ad-caption" data-color="text.secondary">
                  {item.count}× · {item.unique_authors} {t('arabdev2.authors')}
                </span>
              </Stack>
            ))}
          </Stack>
        )}
      </section>

      <Divider />

      <section aria-labelledby="sec-posts-heading">
        <h2 id="sec-posts-heading" className="ad-h5 u-mb-12">
          <Icon name="exclamation-triangle" style={{ marginInlineEnd: 8 }} />
          {t('arabdev2.suspiciousPosts')} ({data.suspicious_posts.length})
        </h2>
        {data.suspicious_posts.length === 0 ? (
          <EmptyState icon={<Icon name="check-circle-o" />} title={t('arabdev2.noSuspiciousPosts')} />
        ) : (
          <Stack spacing={1.5}>
            {data.suspicious_posts.map((post) => (
              <div key={post.id} className="u-p-16 u-border-1 u-border-color-border u-border-radius-4">
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} className="u-justify-content-space-between">
                  <div className="u-min-width-0">
                    <RouterLink to={postPath(post)} className="ad-body1 u-font-weight-700" dir="auto">
                      {post.title || post.public_id || `#${post.id}`}
                    </RouterLink>
                    <p className="ad-caption" data-color="text.secondary">
                      @{post.author.username} · score {post.spam_score}
                      {post.domain ? ` · ${post.domain}` : ''}
                    </p>
                    <Stack direction="row" className="u-flex-wrap-wrap u-gap-6 u-mt-6">
                      {(post.reasons ?? []).map((r) => (
                        <Chip key={r} size="small" label={r} />
                      ))}
                    </Stack>
                  </div>
                  <Stack direction="row" spacing={1} className="u-align-items-flex-start u-flex-wrap-wrap">
                    <Button
                      size="small"
                      variant="outlined"
                      color="inherit"
                      onClick={() => postAction.mutate({ postId: post.id, action: 'restore' })}
                    >
                      {t('arabdev2.restore')}
                    </Button>
                    <Button
                      size="small"
                      variant="outlined"
                      color="error"
                      onClick={() =>
                        setConfirm({
                          kind: 'post',
                          postId: post.id,
                          action: 'remove',
                          title: t('arabdev2.confirmRemovePost'),
                          description: post.title || `#${post.id}`,
                        })
                      }
                    >
                      {t('common.delete')}
                    </Button>
                  </Stack>
                </Stack>
              </div>
            ))}
          </Stack>
        )}
      </section>

      <Divider />

      <section aria-labelledby="sec-accounts-heading">
        <h2 id="sec-accounts-heading" className="ad-h5 u-mb-12">
          <Icon name="users" style={{ marginInlineEnd: 8 }} />
          {t('arabdev2.flaggedAccounts')} ({data.flagged_accounts.length})
        </h2>
        {data.flagged_accounts.length === 0 ? (
          <EmptyState icon={<Icon name="check-circle-o" />} title={t('arabdev2.noFlaggedAccounts')} />
        ) : (
          <Stack spacing={1.5}>
            {data.flagged_accounts.map((acc) => (
              <div key={acc.id} className="u-p-16 u-border-1 u-border-color-border u-border-radius-4">
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} className="u-justify-content-space-between">
                  <div className="u-min-width-0">
                    <Stack direction="row" spacing={1} className="u-align-items-center u-flex-wrap-wrap">
                      <RouterLink to={`/u/${acc.username}`} className="ad-body1 u-font-weight-700" dir="ltr">
                        @{acc.username}
                      </RouterLink>
                      <Chip size="small" label={`${acc.trust_level} (${acc.trust_score})`} />
                      {acc.email_verified ? (
                        <Chip size="small" color="success" label={t('arabdev2.emailVerified')} />
                      ) : (
                        <Chip size="small" color="warning" label={t('arabdev2.emailUnverified')} />
                      )}
                      {acc.suspended && <Chip size="small" color="error" label={t('moderation.suspended')} />}
                    </Stack>
                    <p className="ad-caption u-mt-4" data-color="text.secondary">
                      ID #{acc.id} · {formatFullDate(acc.created_at, language)} · posts(7d): {acc.recent_posts_7d} ·
                      reports: {acc.open_reports} · events(30d): {acc.security_events_30d}
                    </p>
                  </div>
                  <Stack direction="row" spacing={1} className="u-flex-wrap-wrap u-align-items-flex-start">
                    <Button
                      size="small"
                      variant="outlined"
                      color="inherit"
                      onClick={() => userAction.mutate({ userId: acc.id, action: 'mark_legitimate' })}
                    >
                      {t('arabdev2.markLegitimate')}
                    </Button>
                    {acc.suspended || acc.restricted_until ? (
                      <Button
                        size="small"
                        variant="outlined"
                        color="success"
                        onClick={() => userAction.mutate({ userId: acc.id, action: 'restore' })}
                      >
                        {t('arabdev2.restore')}
                      </Button>
                    ) : (
                      <>
                        <Button
                          size="small"
                          variant="outlined"
                          color="warning"
                          onClick={() =>
                            setConfirm({
                              kind: 'user',
                              userId: acc.id,
                              action: 'restrict',
                              days: 7,
                              title: t('arabdev2.confirmRestrict'),
                              description: `@${acc.username}`,
                            })
                          }
                        >
                          {t('arabdev2.restrict7d')}
                        </Button>
                        <Button
                          size="small"
                          variant="outlined"
                          color="error"
                          onClick={() =>
                            setConfirm({
                              kind: 'user',
                              userId: acc.id,
                              action: 'temp_suspend',
                              title: t('arabdev2.confirmSuspend'),
                              description: `@${acc.username}`,
                            })
                          }
                        >
                          {t('arabdev2.suspend')}
                        </Button>
                      </>
                    )}
                  </Stack>
                </Stack>
              </div>
            ))}
          </Stack>
        )}
      </section>

      <Divider />

      <section aria-labelledby="sec-timeline-heading">
        <h2 id="sec-timeline-heading" className="ad-h5 u-mb-12">
          <Icon name="clock-o" style={{ marginInlineEnd: 8 }} />
          {t('arabdev2.securityTimeline')}
        </h2>
        {(events.data ?? []).length === 0 ? (
          <p className="ad-body2" data-color="text.secondary">
            {t('arabdev2.noSecurityEvents')}
          </p>
        ) : (
          <Stack spacing={1}>
            {(events.data ?? []).map((ev) => (
              <Stack
                key={ev.id}
                direction="row"
                className="u-p-12 u-border-1 u-border-color-border u-border-radius-4 u-justify-content-space-between u-flex-wrap-wrap u-gap-8"
              >
                <Stack direction="row" spacing={1} className="u-align-items-center u-flex-wrap-wrap">
                  <Chip size="small" color={SEVERITY_COLOR[ev.severity] ?? 'default'} label={ev.event_type} />
                  {ev.domain && <span dir="ltr" className="ad-caption">{ev.domain}</span>}
                  {ev.user_id && <span className="ad-caption" data-color="text.secondary">user #{ev.user_id}</span>}
                </Stack>
                <span className="ad-caption" data-color="text.secondary">
                  {formatFullDate(ev.created_at, language)}
                </span>
              </Stack>
            ))}
          </Stack>
        )}
      </section>

      {(audits.data ?? []).length > 0 && (
        <>
          <Divider />
          <section aria-labelledby="sec-audit-heading">
            <h2 id="sec-audit-heading" className="ad-h5 u-mb-12">
              <Icon name="history" style={{ marginInlineEnd: 8 }} />
              {t('arabdev2.auditLog')}
            </h2>
            <Stack spacing={1}>
              {audits.data.map((entry) => (
                <div key={entry.id} className="u-p-12 u-border-1 u-border-color-border u-border-radius-4">
                  <p className="ad-body2">
                    <strong>@{entry.moderator_username ?? 'admin'}</strong> → <code>{entry.action}</code>{' '}
                    {entry.target_user_id ? `user #${entry.target_user_id}` : ''}
                    {entry.target_post_id ? ` post #${entry.target_post_id}` : ''}
                  </p>
                  <p className="ad-caption" data-color="text.secondary">
                    {formatFullDate(entry.created_at, language)}
                  </p>
                </div>
              ))}
            </Stack>
          </section>
        </>
      )}

      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.title ?? ''}
        description={confirm?.description ?? ''}
        confirmLabel={t('common.continue')}
        destructive
        pending={userAction.isPending || postAction.isPending}
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          if (!confirm) return;
          if (confirm.kind === 'post') postAction.mutate({ postId: confirm.postId, action: confirm.action });
          else userAction.mutate({ userId: confirm.userId, action: confirm.action, days: confirm.days });
        }}
      />
    </Stack>
  );
}
