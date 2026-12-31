import { Button, Chip, Link, Stack, Icon } from '@/ui';

import { useTranslation } from 'react-i18next';
import { Link as RouterLink } from 'react-router';
import { RelativeTime, UserAvatar } from '@/components/common';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { formatFullDate } from '@/utils/format';
import { postPath } from '@/utils/post';
import { DecisionForm } from './DecisionForm';
export function Person({ user, fallback }) {
  if (!user) {
    return (
      <span className="ad-body2" data-color="text.secondary">
        {fallback}
      </span>
    );
  }
  return (
    <Link component={RouterLink} to={`/u/${user.username}`} variant="body2" className="u-font-weight-700" dir="ltr">
      @{user.username}
    </Link>
  );
}
function ReportRow({ report }) {
  const { t } = useTranslation();
  return (
    <li className="u-py-10">
      <Stack direction="row" spacing={1} className="u-align-items-center u-flex-wrap-wrap">
        <Chip size="small" color="error" variant="outlined" label={t(`report.reasons.${report.reason}`)} />
        <span className="ad-body2" data-color="text.secondary">
          {t('moderation.reportedBy')}
        </span>
        <Person user={report.reporter} fallback={t('moderation.unknownUser')} />
        <span className="ad-body2" data-color="text.secondary">
          · <RelativeTime iso={report.created_at} />
        </span>
      </Stack>
      {report.details && (
        <p
          dir="auto"
          className="ad-body2 u-mt-6 u-px-12 u-py-8 u-bgcolor-sunken u-border-radius-4 u-white-space-pre-wrap"
        >
          {report.details}
        </p>
      )}
    </li>
  );
}
function Outcome({ report }) {
  const { t } = useTranslation();
  const actions = report.action ? report.action.split(',') : [];
  return (
    <div className="u-mt-12">
      <Stack direction="row" spacing={1} className="u-flex-wrap-wrap u-align-items-center">
        <Chip
          size="small"
          color={report.status === 'actioned' ? 'error' : 'success'}
          label={t(`moderation.status_${report.status}`)}
        />
        {actions.map((action) => (
          <Chip key={action} size="small" variant="outlined" label={t(`moderation.action_${action}`)} />
        ))}
        {report.moderator && (
          <span className="ad-caption" data-color="text.secondary">
            {t('moderation.decidedBy', { name: report.moderator.display_name })}
          </span>
        )}
        {report.resolved_at && (
          <span className="ad-caption" data-color="text.secondary">
            · <RelativeTime iso={report.resolved_at} />
          </span>
        )}
      </Stack>
      {report.resolution_note && (
        <p dir="auto" className="ad-body2 u-mt-6" data-color="text.secondary">
          {report.resolution_note}
        </p>
      )}
    </div>
  );
}
export function CaseCard({ item, onDecided }) {
  const { t } = useTranslation();
  const { language } = usePreferences();
  const open = item.reports.some((report) => report.status === 'open');
  const title = item.post?.title ?? item.post_title;
  const author = item.author;
  return (
    <section aria-label={title ?? undefined} className="u-px-16 u-sm-px-20 u-py-16">
      <Stack direction="row" spacing={1} className="u-align-items-center u-flex-wrap-wrap u-mb-8">
        <Chip
          size="small"
          icon={<Icon name="flag-o" />}
          label={t('moderation.reportsCount', { count: item.reports.length })}
        />
        {open && item.post && (
          <Chip
            size="small"
            color={item.hidden ? 'warning' : 'default'}
            variant={item.hidden ? 'filled' : 'outlined'}
            label={item.hidden ? t('moderation.hiddenChip') : t('moderation.visibleChip')}
          />
        )}
        <span className="ad-caption" data-color="text.secondary">
          <RelativeTime iso={item.first_reported_at} />
        </span>
      </Stack>

      <h2 dir="auto" className="ad-h5 u-font-size-1-0625rem u-font-weight-700">
        {item.post ? (
          <Link component={RouterLink} to={postPath(item.post)} color="inherit" underline="hover">
            {title || t('post.by', { name: item.post.author.display_name })}
          </Link>
        ) : (
          title || '—'
        )}
      </h2>

      {author && (
        <Stack direction="row" spacing={1} className="u-align-items-center u-mt-6 u-flex-wrap-wrap">
          <span className="ad-body2" data-color="text.secondary">
            {t('moderation.by')}
          </span>
          <UserAvatar name={author.display_name} src={author.avatar_url} size={22} />
          <span className="ad-body2 u-font-weight-700">{author.display_name}</span>
          <Person user={author} fallback="" />
          {author.suspended && <Chip size="small" color="error" label={t('moderation.authorSuspended')} />}
          {author.restricted_until && (
            <Chip
              size="small"
              color="warning"
              variant="outlined"
              label={t('moderation.authorRestricted', { date: formatFullDate(author.restricted_until, language) })}
            />
          )}
        </Stack>
      )}

      <p
        dir="auto"
        data-color="text.secondary"
        className="ad-body2 u-mt-8 u-display-neg-webkit-box u--webkit-line-clamp-4 u--webkit-box-orient-vertical u-overflow-hidden"
      >
        {item.post_excerpt}
      </p>
      {!item.post && open && (
        <p data-color="text.secondary" className="ad-caption u-mt-4">
          {t('moderation.postGone')}
        </p>
      )}
      {item.post && (
        <Button
          component={RouterLink}
          to={postPath(item.post)}
          target="_blank"
          size="small"
          endIcon={<Icon name="external-link" fontSize="small" />}
          className="u-mt-4 u-px-0"
        >
          {t('moderation.openPost')}
        </Button>
      )}

      <ul className="u-list-style-none u-m-0 u-p-0 u-mt-8">
        {item.reports.map((report) => (
          <ReportRow key={report.id} report={report} />
        ))}
      </ul>

      {open ? <DecisionForm item={item} onDecided={onDecided} /> : <Outcome report={item.reports[0]} />}
    </section>
  );
}
