import { Chip, Skeleton, Icon } from '@/ui';

import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { discoveryApi } from '@/api/misc';
import { queryKeys } from '@/api/queryKeys';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { interestName } from '@/features/users/UserCard';
/** Multi-select chips. Selection is shown by a check icon and fill, not color alone. */
export function InterestSelector({ value, onChange }) {
  const { t } = useTranslation();
  const { language } = usePreferences();
  const { data, isPending } = useQuery({
    queryKey: queryKeys.interests,
    queryFn: discoveryApi.interests,
    staleTime: Infinity,
  });
  if (isPending) {
    return (
      <div className="u-display-flex u-flex-wrap-wrap u-gap-8">
        {Array.from({ length: 16 }, (_, i) => (
          <Skeleton key={i} variant="rounded" width={70 + (i % 4) * 18} height={36} />
        ))}
      </div>
    );
  }
  const toggle = (id) => onChange(value.includes(id) ? value.filter((item) => item !== id) : [...value, id]);
  return (
    <div role="group" aria-label={t('editProfile.interests')} className="u-display-flex u-flex-wrap-wrap u-gap-8">
      {(data ?? []).map((interest) => {
        const selected = value.includes(interest.id);
        return (
          <Chip
            key={interest.id}
            label={interestName(interest, language)}
            icon={selected ? <Icon name="ok" /> : undefined}
            clickable
            onClick={() => toggle(interest.id)}
            aria-pressed={selected}
            variant={selected ? 'filled' : 'outlined'}
            className="u-height-36 u-px-4 u-font-size-0-9375rem"
            style={{
              fontWeight: selected ? 700 : 500,
              borderColor: selected ? 'var(--ad-accent)' : 'var(--ad-strong)',
              backgroundColor: selected ? 'var(--ad-subtle)' : 'transparent',
              color: selected ? 'var(--ad-link)' : 'var(--ad-text)',
            }}
          />
        );
      })}
    </div>
  );
}
