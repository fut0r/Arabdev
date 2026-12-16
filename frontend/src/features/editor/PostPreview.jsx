import { Chip, Stack, Icon } from '@/ui';

import { useTranslation } from 'react-i18next';
import { UserAvatar } from '@/components/common';
import { useCurrentUser } from '@/features/auth/AuthProvider';
import { PostLink } from '@/features/posts/PostCard';
import { PostContent } from '@/features/posts/PostContent';
import { headingFont } from '@/theme/typography';
import { isValidLink } from './Attachments';
/** Renders the draft exactly as readers will see it, using the same content styles. */
export function PostPreview({ title, html, tags, image, linkUrl }) {
  const { t } = useTranslation();
  const user = useCurrentUser();
  const empty = !title.trim() && !html;
  if (empty) {
    return (
      <Stack
        spacing={1.5}
        className="u-align-items-center u-justify-content-center u-color-muted u-py-80 u-px-24 u-text-align-center"
      >
        <Icon name="eye" />
        <p className="ad-body2">{t('editor.previewEmpty')}</p>
      </Stack>
    );
  }
  return (
    <article aria-label={t('editor.preview')} className="u-p-16 u-sm-p-24">
      <Stack direction="row" spacing={1.5} className="u-align-items-center u-mb-16">
        <UserAvatar name={user.display_name} src={user.avatar_url} size={40} />
        <div>
          <p className="ad-body1 u-font-weight-700">{user.display_name}</p>
          <p data-color="text.secondary" dir="ltr" className="ad-body2 u-text-align-start">
            @{user.username}
          </p>
        </div>
      </Stack>
      {title.trim() && (
        <h2
          dir="auto"
          className="ad-body1 u-font-weight-700 u-font-size-1-5rem u-md-font-size-1-75rem u-line-height-1-35 u-mb-16"
          style={{ fontFamily: headingFont }}
        >
          {title}
        </h2>
      )}
      <PostContent html={html} />
      {image && (
        <img
          src={image.url}
          alt={t('post.attachedImage')}
          className="u-display-block u-width-100pct u-border-radius-4 u-border-1 u-border-color-border u-mt-12"
        />
      )}
      {linkUrl.trim() && isValidLink(linkUrl) && <PostLink url={linkUrl.trim()} />}
      {tags.length > 0 && (
        <Stack direction="row" className="u-flex-wrap-wrap u-gap-6 u-mt-12">
          {tags.map((tag) => (
            <Chip key={tag} label={`#${tag}`} size="small" variant="outlined" />
          ))}
        </Stack>
      )}
    </article>
  );
}
