import { Button } from '@/ui';

import { useMemo, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import hljs from 'highlight.js/lib/common';
import 'highlight.js/styles/github-dark.css';
import { sanitizePostHtml, sanitizePreparedArticleHtml } from '@/utils/html';
import { useNotify } from '@/components/Notifier';
import { extractSummary } from './summary';

export function prepareArticle(html, copyLabel) {
  const doc = new DOMParser().parseFromString(sanitizePostHtml(html), 'text/html');
  const headings = [];
  doc.querySelectorAll('h2, h3').forEach((heading, index) => {
    heading.id = `article-section-${index + 1}`;
    const title = heading.textContent.replace(/\s+/g, ' ').trim();
    if (/[^\p{Cf}\s]/u.test(title)) {
      headings.push({ id: heading.id, title, nested: heading.tagName === 'H3' });
    }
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
function ArticleSummary({ content }) {
  const { t, i18n } = useTranslation();
  const [summary, setSummary] = useState(null);
  const expanded = summary !== null;
  return (
    <section className="article-summary">
      <Button
        variant="outlined"
        aria-expanded={expanded}
        onClick={() => setSummary(expanded ? null : extractSummary(content.current, i18n.language))}
      >
        {t(expanded ? 'community.hideSummary' : 'community.summarize')}
      </Button>
      {expanded && (
        <div role="status">
          <p>{t(summary.length ? 'community.summaryDescription' : 'community.summaryShort')}</p>
          {summary.map((sentence) => (
            <p dir="auto" key={sentence}>
              {sentence}
            </p>
          ))}
        </div>
      )}
    </section>
  );
}

export function ArticleReader({ html, isArticle = true }) {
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
      {isArticle && <ArticleSummary key={html} content={content} />}
      {article.headings.length > 1 && (
        <nav
          aria-label={t('community.toc')}
          className="article-index u-bgcolor-sunken u-border-radius-4 u-p-16 u-mb-24"
        >
          <p className="ad-body1 u-mb-8 u-font-weight-700">{t('community.toc')}</p>
          <ol style={{ margin: 0, paddingInlineStart: 24, textAlign: 'start' }}>
            {article.headings.map((h) => (
              <li key={h.id} className={h.nested ? 'nested' : undefined}>
                <a href={`#${h.id}`} dir="auto" style={{ unicodeBidi: 'isolate' }}>
                  {h.title}
                </a>
              </li>
            ))}
          </ol>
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
