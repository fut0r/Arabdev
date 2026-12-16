import { useLayoutEffect, useMemo, useRef } from 'react';
import { sanitizePostHtml } from '@/utils/html';

export function PostContent({ html, clampHeight, onOverflowChange }) {
  const ref = useRef(null);
  const safeHtml = useMemo(() => sanitizePostHtml(html), [html]);
  useLayoutEffect(() => {
    if (clampHeight && ref.current) onOverflowChange?.(ref.current.scrollHeight > clampHeight + 8);
  }, [safeHtml, clampHeight, onOverflowChange]);
  return (
    <div
      ref={ref}
      dir="auto"
      className="ad-prose"
      style={clampHeight ? { maxHeight: clampHeight, overflow: 'hidden' } : undefined}
      // Only the sanitized HTML from sanitizePostHtml reaches this node.
      // oxlint-disable-next-line react/no-danger
      dangerouslySetInnerHTML={{ __html: safeHtml }}
    />
  );
}
