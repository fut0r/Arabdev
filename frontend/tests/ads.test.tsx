import { act, render } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GoogleAd } from '@/features/ads/GoogleAd';
import { ensureAdSense } from '@/features/ads/loadAdSense';
import { ArticleAd, DiscoveryAdTarget, feedAdAfter, hasSubstantialContent } from '@/features/ads/placements';
import { hasNoPublicPosts, PagedPosts } from '@/features/posts/PagedPosts';
import '@/i18n';

vi.mock('@/features/ads/loadAdSense', () => ({ ensureAdSense: vi.fn() }));
vi.mock('@/features/posts/PostCard', () => ({ PostCard: () => <article /> }));
vi.mock('@/components/LoadingState', () => ({ PostListSkeleton: () => null }));
vi.mock('@/components/common', () => ({ ErrorState: () => null }));
vi.mock('@/components/Pagination', () => ({ Pagination: () => null }));

const posts = Array.from({ length: 20 }, (_, id) => ({
  id: id + 1,
  kind: 'article',
  under_review: false,
  reading_minutes: 3,
  content_html: '<p>Public article</p>',
  excerpt: 'طريقة اختبار تطبيق الويب محليًا قبل نشره، ومراجعة سلوك الواجهة في الحالات المختلفة. '.repeat(2) + id,
}));
const page = { items: posts, total: posts.length, pages: 1 };
const push = vi.fn();
let intersect: (visible: boolean) => void;
let resize: () => void;
let width: number;

beforeEach(() => {
  width = 320;
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => width);
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  vi.mocked(ensureAdSense).mockResolvedValue(true);
  vi.stubGlobal('adsbygoogle', { push });
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(listener: (entries: { isIntersecting: boolean }[]) => void) {
        intersect = (isIntersecting) => listener([{ isIntersecting }]);
      }
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(listener: () => void) {
        resize = listener;
      }
      observe() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe('public list metadata', () => {
  it('marks only confirmed empty or wholly moderated lists as empty', () => {
    const empty = { isSuccess: true, data: { items: [], total: 0 } };
    expect(hasNoPublicPosts(empty)).toBe(true);
    expect(hasNoPublicPosts({ ...empty, isFetching: true })).toBe(false);
    expect(hasNoPublicPosts({ ...empty, isPlaceholderData: true })).toBe(false);
    expect(hasNoPublicPosts({ isPending: true })).toBe(false);
    expect(hasNoPublicPosts({ ...empty, data: { items: [], total: 2 } })).toBe(false);
    expect(hasNoPublicPosts({ ...empty, data: { items: [{ under_review: true }], total: 1 } })).toBe(true);
    expect(hasNoPublicPosts({ ...empty, data: page })).toBe(false);
  });
});

describe('placement eligibility', () => {
  it('requires distinct previews and ignores link-only, short or moderated posts', () => {
    expect(hasSubstantialContent([])).toBe(false);
    expect(hasSubstantialContent(undefined)).toBe(false);
    expect(hasSubstantialContent(posts.slice(0, 2))).toBe(false);
    expect(hasSubstantialContent([posts[0], posts[1], posts[1]])).toBe(false);
    expect(hasSubstantialContent(posts.map(() => ({ excerpt: 'short' })))).toBe(false);
    expect(
      hasSubstantialContent(posts.map((p) => ({ excerpt: 'https://example.org/' + p.id + 'a'.repeat(200) }))),
    ).toBe(false);
    expect(hasSubstantialContent([...posts, { under_review: true }])).toBe(false);
    expect(hasSubstantialContent(posts.slice(0, 3))).toBe(true);
  });

  it('limits feed placements to two, only between substantial groups', () => {
    expect(posts.map((_, index) => feedAdAfter(index, posts)).filter(Boolean)).toEqual(['feed', 'feedAlt']);
    expect(feedAdAfter(2, posts.slice(0, 3))).toBeNull();
    expect(feedAdAfter(8, posts.slice(0, 9))).toBeNull();
    expect(feedAdAfter(2, [{ excerpt: 'short' }, ...posts])).toBeNull();
  });

  it('omits ads on missing, moderated, thin, and non-article posts', () => {
    const post = posts[0];
    const { container, rerender } = render(<ArticleAd post={undefined} />);
    for (const change of [
      { under_review: true },
      { kind: 'note' },
      { excerpt: '' },
      { content_html: ' ' },
      { reading_minutes: 1 },
    ]) {
      rerender(<ArticleAd post={{ ...post, ...change }} />);
      expect(container).toBeEmptyDOMElement();
    }
    expect(ensureAdSense).not.toHaveBeenCalled();
    rerender(<ArticleAd post={post} />);
    expect(container.querySelector('aside')).toBeInTheDocument();
  });

  it('only mounts the sidebar for a loaded public list, never stale, empty or failed pages', () => {
    const { container: target } = render(<></>);
    function list(query: object, adPlacement?: string) {
      return (
        <DiscoveryAdTarget value={target}>
          <PagedPosts query={query} page={1} onPageChange={vi.fn()} empty={null} adPlacement={adPlacement} />
        </DiscoveryAdTarget>
      );
    }
    const { container, rerender } = render(list({ data: page }));
    expect(container.querySelector('aside')).toBeNull();
    rerender(list({ data: page }, 'sidebar'));
    expect(target.querySelector('aside')).toBeInTheDocument();
    for (const query of [
      { data: page, isPlaceholderData: true },
      { isPending: true },
      { isError: true },
      { data: { items: [], total: 0 } },
    ]) {
      rerender(list(query, 'sidebar'));
      expect(target).toBeEmptyDOMElement();
      expect(container.querySelector('aside')).toBeNull();
    }
  });
});

describe('Google ad lifecycle', () => {
  it('waits for visibility and width, requests once, and leaves filled units intact', async () => {
    width = 0;
    const { container } = render(
      <StrictMode>
        <GoogleAd unit="display" />
      </StrictMode>,
    );
    await act(async () => intersect(true));
    expect(ensureAdSense).not.toHaveBeenCalled();
    intersect(false);
    width = 320;
    await act(async () => resize());
    expect(container.querySelector('ins')).toBeNull();
    await act(async () => intersect(true));
    const ins = container.querySelector('ins')!;
    expect(ins).toHaveAttribute('data-ad-client', 'ca-pub-9780622975838808');
    expect(ins).toHaveAttribute('data-ad-slot', '7751924472');
    expect(ins).toHaveAttribute('data-full-width-responsive', 'true');
    await act(async () => ins.setAttribute('data-ad-status', 'filled'));
    intersect(false);
    intersect(true);
    resize();
    expect(ins).toBeInTheDocument();
    expect(push).toHaveBeenCalledTimes(1);
  });

  it('leaves AdSense-optimized spaces under Google control', async () => {
    const { container } = render(<GoogleAd unit="display" />);
    await act(async () => intersect(true));
    const ins = container.querySelector('ins')!;
    await act(async () => ins.setAttribute('data-ad-status', 'unfill-optimized'));
    expect(ins).toBeInTheDocument();
    expect(push).toHaveBeenCalledTimes(1);
  });

  it('does not submit if the slot disappeared while the script loaded', async () => {
    const { unmount } = render(<GoogleAd unit="feed" />);
    intersect(true);
    unmount();
    await act(async () => {});
    expect(push).not.toHaveBeenCalled();
  });

  it('does not request a fixed banner until its own container fits', async () => {
    const { container } = render(<GoogleAd unit="banner" />);
    await act(async () => intersect(true));
    expect(push).not.toHaveBeenCalled();
    width = 728;
    await act(async () => resize());
    expect(container.querySelector('ins')).toHaveStyle({ width: '728px', height: '90px' });
  });

  it('removes unfilled units without a replacement or another request', async () => {
    const { container } = render(<GoogleAd unit="feedAlt" />);
    await act(async () => intersect(true));
    const ins = container.querySelector('ins')!;
    expect(ins).toHaveAttribute('data-ad-format', 'fluid');
    expect(ins).toHaveAttribute('data-ad-layout-key', '-fb+5w+4e-db+86');
    await act(async () => ins.setAttribute('data-ad-status', 'unfilled'));
    expect(container).toBeEmptyDOMElement();
    expect(push).toHaveBeenCalledTimes(1);
  });

  it('removes the entire placement when the loader is disabled or blocked', async () => {
    vi.mocked(ensureAdSense).mockResolvedValue(false);
    const { container } = render(<GoogleAd unit="display" />);
    await act(async () => intersect(true));
    expect(container).toBeEmptyDOMElement();
    expect(push).not.toHaveBeenCalled();
  });

  it('collapses a refused request without retrying', async () => {
    push.mockImplementationOnce(() => {
      throw new Error('blocked');
    });
    const { container } = render(<GoogleAd unit="display" />);
    await act(async () => intersect(true));
    expect(container).toBeEmptyDOMElement();
    expect(push).toHaveBeenCalledTimes(1);
  });
});
