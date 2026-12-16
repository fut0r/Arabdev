import { useQueries } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { intlLocale } from '@/i18n';
import { API_ORIGIN } from '@/site';
import { Icon } from '@/ui';

const counts = [
  { key: 'developers', icon: 'users', path: 'developers?limit=1' },
  { key: 'posts', icon: 'file-text-o', path: 'browse?limit=1' },
  { key: 'questions', icon: 'comments-o', path: 'browse?kind=question&limit=1' },
];

// Signed-in feeds apply the viewer's personal filters. Read the public totals
// without a session and only retain the count in the query cache.
async function publicTotal(path) {
  const response = await fetch(`${API_ORIGIN}/api/v1/${path}`, { credentials: 'omit' });
  if (!response.ok) throw new Error(`Community count failed (${response.status})`);
  const { total } = await response.json();
  return Number.isSafeInteger(total) && total >= 0 ? total : null;
}

export function CommunityStats() {
  const { t, i18n } = useTranslation();
  const results = useQueries({
    queries: counts.map(({ key, path }) => ({
      queryKey: ['public-count', key],
      queryFn: () => publicTotal(path),
      staleTime: 5 * 60_000,
      retry: false,
    })),
  });
  const pending = results.some((result) => result.isPending);
  if (!pending && !results.some((result) => Number.isSafeInteger(result.data))) return null;
  const format = new Intl.NumberFormat(intlLocale(i18n.language));
  return (
    <section className="community-stats" aria-label={t('home.statsTitle')} aria-busy={pending}>
      <dl className="shell-width">
        {counts.map(({ key, icon }, index) => {
          const { data, isPending } = results[index];
          if (!isPending && !Number.isSafeInteger(data)) return null;
          return (
            <div key={key}>
              <dt>
                <Icon name={icon} />
                {t('home.' + key)}
              </dt>
              <dd>
                {!isPending ? format.format(data) : <span className="count-loading" aria-label={t('common.loading')} />}
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}
