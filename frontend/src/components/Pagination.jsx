import { useTranslation } from 'react-i18next';
import { Button, Icon } from '@/ui';
import { useIsMobile } from '@/hooks';
import { usePreferences } from '@/features/preferences/PreferencesProvider';

export function Pagination({ page, pages, onChange }) {
  const { t } = useTranslation();
  const mobile = useIsMobile();
  const { direction } = usePreferences();
  if (pages <= 1) return null;
  const rtl = direction === 'rtl';
  const nearby = [...new Set([1, page - 1, page, page + 1, pages].filter((n) => n > 0 && n <= pages))];
  return (
    <nav className="ad-pagination" aria-label={t('common.pagination')}>
      <Button
        disabled={page === 1}
        onClick={() => onChange(page - 1)}
        color="inherit"
        aria-label={t('common.previous')}
      >
        <Icon name={rtl ? 'chevron-right' : 'chevron-left'} />
        {!mobile && t('common.previous')}
      </Button>
      {mobile ? (
        <span aria-live="polite">{t('common.pageOf', { page, pages })}</span>
      ) : (
        <div>
          {nearby.map((n, i) => (
            <span key={n}>
              {n - nearby[i - 1] > 1 && <span aria-hidden> … </span>}
              <Button
                aria-current={n === page ? 'page' : undefined}
                variant={n === page ? 'contained' : 'outlined'}
                onClick={() => onChange(n)}
              >
                {n}
              </Button>
            </span>
          ))}
        </div>
      )}
      <Button disabled={page >= pages} color="inherit" aria-label={t('common.next')} onClick={() => onChange(page + 1)}>
        {!mobile && t('common.next')}
        <Icon name={rtl ? 'chevron-left' : 'chevron-right'} />
      </Button>
    </nav>
  );
}
