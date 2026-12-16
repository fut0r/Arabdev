import { Button, Link, Stack } from '@/ui';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink } from 'react-router';
import { errorMessage } from '@/api/errors';
import { queryKeys } from '@/api/queryKeys';
import { usersApi } from '@/api/users';
import { UserAvatar } from '@/components/common';
import { useNotify } from '@/components/Notifier';
import { Pagination } from '@/components/Pagination';
/** The accounts you have blocked, each with a way to unblock. */
export function BlockedAccounts() {
  const { t } = useTranslation();
  const notify = useNotify();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: queryKeys.blocked(page),
    queryFn: () => usersApi.blocked(page),
    placeholderData: keepPreviousData,
  });
  const unblock = useMutation({
    mutationFn: usersApi.unblock,
    onSuccess: () => {
      notify(t('block.unblocked'));
      void queryClient.invalidateQueries({ queryKey: ['blocked'] });
      void queryClient.invalidateQueries({ queryKey: ['profile'] });
    },
    onError: (error) => notify(errorMessage(error, t), 'error'),
  });
  if (query.isPending) return null;
  if (query.isError || query.data.total === 0) {
    return (
      <p className="ad-body2" data-color="text.secondary">
        {t('block.none')}
      </p>
    );
  }
  return (
    <div>
      <Stack component="ul" spacing={1.5} className="u-list-style-none u-m-0 u-p-0">
        {query.data.items.map((account) => (
          <Stack component="li" key={account.id} direction="row" spacing={1.5} className="u-align-items-center">
            <UserAvatar name={account.display_name} src={account.avatar_url} size={36} />
            <div className="u-flex-1 u-min-width-0">
              <Link component={RouterLink} to={`/u/${account.username}`} color="inherit" className="u-font-weight-700">
                {account.display_name}
              </Link>
              <p data-color="text.secondary" dir="ltr" className="ad-body2 u-text-align-start">
                @{account.username}
              </p>
            </div>
            <Button
              size="small"
              variant="outlined"
              onClick={() => unblock.mutate(account.id)}
              loading={unblock.isPending && unblock.variables === account.id}
            >
              {t('block.unblock')}
            </Button>
          </Stack>
        ))}
      </Stack>
      {query.data.pages > 1 && <Pagination page={page} pages={query.data.pages} onChange={setPage} />}
    </div>
  );
}
