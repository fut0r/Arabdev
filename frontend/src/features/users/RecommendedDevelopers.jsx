import { Divider } from '@/ui';

import { useQuery } from '@tanstack/react-query';
import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { ErrorState } from '@/components/common';
import { errorMessage } from '@/api/errors';
import { queryKeys } from '@/api/queryKeys';
import { usersApi } from '@/api/users';
import { UserListSkeleton } from '@/components/LoadingState';
import { UserCard } from './UserCard';
export function RecommendedDevelopers({ limit = 5, dense = false, onFollowChange }) {
  const { t } = useTranslation();
  const { data, isPending, error, refetch } = useQuery({
    queryKey: queryKeys.recommended(limit),
    queryFn: () => usersApi.recommended(limit),
    staleTime: 60_000,
  });
  if (isPending) return <UserListSkeleton count={Math.min(limit, 3)} />;
  if (error) return <ErrorState message={errorMessage(error, t)} onRetry={() => void refetch()} />;
  if (!data.length) {
    return (
      <p data-color="text.secondary" className="ad-body2 u-px-16 u-pb-16">
        {t('onboarding.peopleEmpty')}
      </p>
    );
  }
  return (
    <div>
      {data.map((user, index) => (
        <Fragment key={user.id}>
          {index > 0 && !dense && <Divider />}
          <UserCard user={user} dense={dense} onFollowChange={onFollowChange} />
        </Fragment>
      ))}
    </div>
  );
}
