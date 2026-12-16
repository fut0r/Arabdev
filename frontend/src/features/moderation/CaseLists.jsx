import { Button, Divider, Stack, Icon } from '@/ui';

import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { errorMessage } from '@/api/errors';
import { moderationApi } from '@/api/moderation';
import { queryKeys } from '@/api/queryKeys';
import { ErrorState, UserAvatar } from '@/components/common';
import { EmptyState } from '@/components/EmptyState';
import { UserListSkeleton } from '@/components/LoadingState';
import { useNotify } from '@/components/Notifier';
import { Pagination } from '@/components/Pagination';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { formatFullDate } from '@/utils/format';
import { CaseCard, Person } from './CaseCard';
import { useInvalidateModeration } from './useInvalidateModeration';
export function CaseList({ status }) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get('page') ?? '1') || 1);
  const query = useQuery({
    queryKey: queryKeys.moderationCases(status, page),
    queryFn: () => moderationApi.cases(status, page),
    placeholderData: keepPreviousData,
  });
  if (query.isPending) return <UserListSkeleton count={3} />;
  if (query.isError) return <ErrorState message={errorMessage(query.error, t)} onRetry={() => void query.refetch()} />;
  if (query.data.total === 0) {
    return (
      <EmptyState
        icon={<Icon name="shield" />}
        title={status === 'open' ? t('moderation.emptyOpen') : t('moderation.emptyResolved')}
      />
    );
  }
  return (
    <div style={{ opacity: query.isPlaceholderData ? 0.6 : 1 }}>
      {query.data.items.map((item, index) => (
        <Fragment key={`${item.case_id}-${item.reports.length}`}>
          {index > 0 && <Divider />}
          <CaseCard item={item} onDecided={() => undefined} />
        </Fragment>
      ))}
      <Divider />
      <Pagination
        page={page}
        pages={query.data.pages}
        onChange={(next) =>
          setParams((current) => {
            current.set('page', String(next));
            return current;
          })
        }
      />
    </div>
  );
}
/** The case a moderator opened from the email: /admin/reports?report=42 */
export function LinkedCase({ reportId, onDone }) {
  const { t } = useTranslation();
  const query = useQuery({
    queryKey: queryKeys.moderationCase(reportId),
    queryFn: () => moderationApi.case(reportId),
  });
  if (query.isPending) return <UserListSkeleton count={1} />;
  if (query.isError) return <ErrorState message={errorMessage(query.error, t)} onRetry={() => void query.refetch()} />;
  return (
    <>
      <CaseCard item={query.data} onDecided={onDone} />
      <Divider />
      <div className="u-p-16 u-text-align-center">
        <Button onClick={onDone}>{t('common.seeAll')}</Button>
      </div>
    </>
  );
}
export function RestrictedList() {
  const { t } = useTranslation();
  const { language } = usePreferences();
  const notify = useNotify();
  const invalidate = useInvalidateModeration();
  const query = useQuery({ queryKey: queryKeys.restricted, queryFn: moderationApi.restricted });
  const lift = useMutation({
    mutationFn: moderationApi.lift,
    onSuccess: () => {
      notify(t('moderation.lifted'));
      invalidate();
    },
    onError: (error) => notify(errorMessage(error, t), 'error'),
  });
  if (query.isPending) return <UserListSkeleton count={3} />;
  if (query.isError) return <ErrorState message={errorMessage(query.error, t)} onRetry={() => void query.refetch()} />;
  if (query.data.length === 0) {
    return <EmptyState icon={<Icon name="shield" />} title={t('moderation.emptyRestricted')} />;
  }
  return (
    <ul className="u-list-style-none u-m-0 u-p-0">
      {query.data.map((account, index) => (
        <Fragment key={account.id}>
          {index > 0 && <Divider component="li" role="presentation" />}
          <Stack component="li" direction="row" spacing={1.5} className="u-align-items-center u-px-16 u-py-12">
            <UserAvatar name={account.display_name} src={account.avatar_url} size={40} />
            <div className="u-flex-1 u-min-width-0">
              <Stack direction="row" spacing={0.75} className="u-align-items-baseline u-flex-wrap-wrap">
                <p className="ad-body1 ad-truncate u-font-weight-700">{account.display_name}</p>
                <Person user={account} fallback="" />
              </Stack>
              <p className="ad-body2" data-color={account.suspended ? 'error' : 'text.secondary'}>
                {account.suspended
                  ? t('moderation.suspended')
                  : account.restricted_until
                    ? t('moderation.restrictedUntil', { date: formatFullDate(account.restricted_until, language) })
                    : null}
              </p>
              {account.restriction_reason && (
                <p className="ad-caption" data-color="text.secondary" dir="auto">
                  {account.restriction_reason}
                </p>
              )}
            </div>
            <Button
              size="small"
              variant="outlined"
              onClick={() => lift.mutate(account.id)}
              loading={lift.isPending && lift.variables === account.id}
            >
              {t('moderation.lift')}
            </Button>
          </Stack>
        </Fragment>
      ))}
    </ul>
  );
}
