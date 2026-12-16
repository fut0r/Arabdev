import { createContext, useContext } from 'react';
import { createPortal } from 'react-dom';

import { useMediaQuery } from '@/hooks';
import { GoogleAd } from './GoogleAd';

// These are ArabDev's editorial thresholds. Count what visitors actually
// see in the previews, excluding URLs and repeated copies of the same post.
const MIN_PREVIEW_LENGTH = 120;
function excerpt(post) {
  return (
    post?.excerpt
      ?.replace(/https?:\/\/\S+/gi, '')
      .replace(/\s+/g, ' ')
      .trim() ?? ''
  );
}

export function hasSubstantialContent(posts) {
  if (!posts?.length || posts.some((post) => post?.under_review)) return false;
  const previews = new Set(posts.map(excerpt).filter((text) => text.length >= MIN_PREVIEW_LENGTH));
  return previews.size >= 3;
}

const feedUnits = new Map([
  [3, { start: 0, unit: 'feed' }],
  [9, { start: 3, unit: 'feedAlt' }],
]);

export function feedAdAfter(index, posts) {
  const count = index + 1;
  const placement = feedUnits.get(count);
  if (!placement || count >= posts.length || posts.some((post) => post?.under_review)) return null;
  return hasSubstantialContent(posts.slice(placement.start, count)) ? placement.unit : null;
}

export function FeedAd({ unit }) {
  return <GoogleAd unit={unit} className="u-border-top-1 u-border-color-border u-px-16" />;
}

// The public discovery list owns eligibility and lifetime. Its sidebar is
// rendered by the shared layout, including when no list is available.
export const DiscoveryAdTarget = createContext(null);
export function DiscoveryAd() {
  const target = useContext(DiscoveryAdTarget);
  return target ? createPortal(<GoogleAd unit="display" />, target) : null;
}

export function ArticleAd({ post }) {
  if (
    post?.kind !== 'article' ||
    post.under_review ||
    (post.reading_minutes ?? 0) < 2 ||
    !post.content_html?.trim() ||
    excerpt(post).length < MIN_PREVIEW_LENGTH
  ) {
    return null;
  }
  return <GoogleAd key={post.id} unit="display" className="u-px-16 u-sm-px-24" />;
}

export function HomepageAd({ kind }) {
  const wide = useMediaQuery('(min-width: 800px)');
  if (kind === 'banner' && !wide) return null;
  return <GoogleAd key={kind} unit={kind} />;
}
