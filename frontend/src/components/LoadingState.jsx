import { CircularProgress, Divider, Skeleton, Stack } from '@/ui';

import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
/** Placeholder rows shaped like the content they stand in for, so the page doesn't jump. */
export function PostListSkeleton({ count = 4 }) {
  const { t } = useTranslation();
  return (
    <div aria-busy="true" aria-label={t('common.loading')}>
      {Array.from({ length: count }, (_, index) => (
        <Fragment key={index}>
          {index > 0 && <Divider />}
          <Stack direction="row" spacing={1.5} className="u-p-16">
            <Skeleton variant="circular" width={40} height={40} className="u-flex-shrink-0" />
            <div className="u-flex-1">
              <Skeleton width="35%" height={20} />
              <Skeleton width="80%" height={28} className="u-mt-4" />
              <Skeleton width="100%" />
              <Skeleton width="92%" />
              <Stack direction="row" spacing={3} className="u-mt-8">
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} width={40} height={24} />
                ))}
              </Stack>
            </div>
          </Stack>
        </Fragment>
      ))}
    </div>
  );
}
export function UserListSkeleton({ count = 3 }) {
  return (
    <Stack spacing={2} className="u-p-16" aria-busy="true">
      {Array.from({ length: count }, (_, index) => (
        <Stack key={index} direction="row" spacing={1.5} className="u-align-items-center">
          <Skeleton variant="circular" width={40} height={40} />
          <div className="u-flex-1">
            <Skeleton width="50%" />
            <Skeleton width="30%" />
          </div>
          <Skeleton variant="rounded" width={72} height={32} />
        </Stack>
      ))}
    </Stack>
  );
}
export function LoadingState({ minHeight = 240 }) {
  const { t } = useTranslation();
  return (
    <div className="u-display-grid u-place-items-center" style={{ minHeight: minHeight }}>
      <CircularProgress aria-label={t('common.loading')} size={32} />
    </div>
  );
}
