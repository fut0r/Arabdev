import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { accentColors, getContrastRatio } from '@/theme/theme';
import {
  DEFAULT_APPEARANCE,
  normalizeAppearance,
  readAppearance,
  APPEARANCE_KEY,
} from '@/features/preferences/appearance';
import { PreferencesProvider, usePreferences } from '@/features/preferences/PreferencesProvider';
import { neutralLight, neutralDark } from '@/theme/colors';
import { extractSummary } from '@/features/posts/summary';
import { ArticleReader, prepareArticle } from '@/features/posts/ArticleReader';
import '@/i18n';
vi.mock('@/components/Notifier', () => ({ useNotify: () => vi.fn() }));
function Controls() {
  const { appearance, setAppearance, setLanguage } = usePreferences();
  return (
    <>
      <button
        onClick={() => {
          setAppearance({ background: 'grid', font_family: 'system', font_size: 20 });
          setLanguage('en');
        }}
      >
        Customize
      </button>
      <output>
        {appearance.background}/{appearance.font_size}
      </output>
    </>
  );
}
describe('reader preferences', () => {
  it('persists choices and applies language direction', () => {
    render(
      <MemoryRouter>
        <PreferencesProvider>
          <Controls />
        </PreferencesProvider>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByText('Customize'));
    expect(screen.getByText('grid/20')).toBeInTheDocument();
    expect(readAppearance().font_family).toBe('system');
    expect(document.documentElement.dir).toBe('ltr');
  });
  it('rejects arbitrary styles, font URLs and invalid persisted values', () => {
    expect(
      normalizeAppearance({
        accent_color: 'url(https://evil.invalid)',
        font_family: 'external',
        font_size: 999,
        background: 'image',
      }),
    ).toEqual(DEFAULT_APPEARANCE);
    localStorage.setItem(APPEARANCE_KEY, '{broken');
    expect(readAppearance()).toEqual(DEFAULT_APPEARANCE);
  });
  it.each(['#FFFFFF', '#000000', '#808080', '#D0152B', '#00FF00', '#FFFF00'])(
    'keeps readable labels for %s',
    (color) => {
      for (const scheme of ['light', 'dark'] as const) {
        const { contrast, link } = accentColors(color, scheme === 'dark');
        const background = scheme === 'dark' ? neutralDark : neutralLight;
        expect(getContrastRatio(color, contrast)).toBeGreaterThanOrEqual(4.5);
        expect(getContrastRatio(link, background.paper)).toBeGreaterThanOrEqual(4.5);
      }
    },
  );
});
describe('article reading', () => {
  it('builds safe stable anchors and copyable highlighted code', () => {
    const source =
      '<h2>مرحبا</h2><h3>Example</h3><pre><code class="language-js">const answer = 42;</code></pre><script>alert(1)</script><img src="x" onerror="alert(2)">';
    const article = prepareArticle(source, 'Copy');
    expect(article.headings.map((h) => h.id)).toEqual(['article-section-1', 'article-section-2']);
    expect(article.codes).toEqual(['const answer = 42;']);
    expect(article.html).toContain('data-copy-code="0"');
    expect(article.html).toContain('hljs-');
    expect(article.html).not.toMatch(/<script|onerror=/);
  });
});

describe('reader regressions', () => {
  it('omits blank titles while keeping old fragments valid', () => {
    const article = prepareArticle('<h2>أولاً</h2><h2>&nbsp;&#8203;</h2><h3>API <code>GET</code></h3>', 'Copy');
    expect(article.headings.map(({ id, title }) => [id, title])).toEqual([
      ['article-section-1', 'أولاً'],
      ['article-section-3', 'API GET'],
    ]);
    expect(article.html).toContain('id="article-section-3"');
  });
  it('uses distinct sentences from the article, excluding tables, quotes and code', () => {
    const content = document.createElement('div');
    const lines = [
      'تستخدم التطبيقات ذاكرة التخزين المؤقت.',
      'Cache keys identify stored values.',
      'تتغير مفاتيح التخزين عند تحديث البيانات.',
      'A stale cache can show outdated values.',
    ];
    content.innerHTML =
      '<blockquote><p>Never include this quote.</p></blockquote><table><tbody><tr><td><p>Never include this table.</p></td></tr></tbody></table><pre><code>Never include this code.</code></pre>' +
      [...lines, lines[0]].map((s) => '<p>' + s + '</p>').join('');
    const result = extractSummary(content, 'ar');
    expect(result).toHaveLength(2);
    expect(result).toEqual(lines.filter((line) => result.includes(line)));
  });
  it('resets an open summary on article change and hides the tool on notes', () => {
    const { container, rerender } = render(<ArticleReader html="<p>A short text.</p>" />);
    const trigger = container.querySelector('.article-summary button')!;
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(container.querySelector('.article-summary [role=status]')).toHaveTextContent(/\S/);
    rerender(<ArticleReader html="<p>Another article</p>" />);
    expect(container.querySelector('.article-summary button')).toHaveAttribute('aria-expanded', 'false');
    rerender(<ArticleReader html="<p>Short note</p>" isArticle={false} />);
    expect(container.querySelector('.article-summary')).toBeNull();
  });
});
