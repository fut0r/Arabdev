import { Button, Link, Stack } from '@/ui';

import { useMemo, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import hljs from 'highlight.js/lib/common';
import 'highlight.js/styles/github-dark.css';
import { sanitizePostHtml, sanitizePreparedArticleHtml } from '@/utils/html';
import { useNotify } from '@/components/Notifier';
export function prepareArticle(html, copyLabel) {
  const doc = new DOMParser().parseFromString(sanitizePostHtml(html), 'text/html');
  const headings = Array.from(doc.querySelectorAll('h2, h3')).map((heading, index) => {
    heading.id = `article-section-${index + 1}`;
    return { id: heading.id, title: heading.textContent ?? '', nested: heading.tagName === 'H3' };
  });
  const codes = [];
  doc.querySelectorAll('pre').forEach((pre) => {
    const code = pre.querySelector('code');
    if (!code) return;
    const value = code.textContent ?? '';
    codes.push(value);
    const language = Array.from(code.classList)
      .find((c) => c.startsWith('language-'))
      ?.slice(9);
    // Bound highlighting work for large code blocks. highlight.js escapes source text.
    if (value.length <= 20000)
      code.innerHTML =
        language && hljs.getLanguage(language)
          ? hljs.highlight(value, { language }).value
          : hljs.highlightAuto(value, ['javascript', 'typescript', 'python', 'css', 'xml', 'json', 'bash', 'sql'])
              .value;
    pre.dir = 'ltr';
    pre.tabIndex = 0;
    const button = doc.createElement('button');
    button.type = 'button';
    button.dataset.copyCode = String(codes.length - 1);
    button.textContent = copyLabel;
    pre.before(button);
  });
  return { html: sanitizePreparedArticleHtml(doc.body.innerHTML), headings, codes };
}
export function ArticleReader({ html }) {
  const { t } = useTranslation();
  const notify = useNotify();
  const article = useMemo(() => prepareArticle(html, t('community.copyCode')), [html, t]);
  const content = useRef(null);
  useEffect(() => {
    const buttons = content.current.querySelectorAll('button[data-copy-code]');
    async function copy(event) {
      const code = article.codes[Number(event.currentTarget.dataset.copyCode)];
      if (code === undefined) return;
      try {
        await navigator.clipboard.writeText(code);
        notify(t('community.copied'));
      } catch {
        notify(t('community.copyFailed'), 'error');
      }
    }
    buttons.forEach((button) => button.addEventListener('click', copy));
    return () => buttons.forEach((button) => button.removeEventListener('click', copy));
  }, [article, notify, t]);
  return (
    <>
      {article.headings.length > 1 && (
        <nav aria-label={t('community.toc')} className="u-bgcolor-sunken u-border-radius-4 u-p-16 u-mb-24">
          <p className="ad-body1 u-mb-8 u-font-weight-700">{t('community.toc')}</p>
          <Stack component="ol" className="u-m-0 u-padding-inline-start-24">
            {article.headings.map((h) => (
              <li key={h.id} style={{ marginInlineStart: (h.nested ? 2 : 0) * 8 }}>
                <Link href={`#${h.id}`} className="u-display-inline-block u-py-4">
                  {h.title}
                </Link>
              </li>
            ))}
          </Stack>
        </nav>
      )}
      <div
        ref={content}
        dir="auto"
        className="ad-prose"
        // oxlint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: article.html }}
      />
      <Button href="#post-title" className="u-mt-16">
        {t('community.backToTop')}
      </Button>
    </>
  );
}
