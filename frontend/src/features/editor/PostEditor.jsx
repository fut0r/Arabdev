import { Alert, InputBase } from '@/ui';

import { EditorContent } from '@tiptap/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { layout } from '@/theme/tokens';
import { headingFont } from '@/theme/typography';
import { useArabDevEditor } from './editorConfig';
import { EditorToolbar } from './EditorToolbar';
const RAW_MARKDOWN_PATTERN = /(```|<p>#{1,4}\s)/;
/** Title + toolbar + rich text body. The toolbar sticks under the app bar on long posts. */
export function PostEditor({ title, onTitleChange, initialHtml, onHtmlChange, contentError }) {
  const { t } = useTranslation();
  const [markdownHint, setMarkdownHint] = useState(() => RAW_MARKDOWN_PATTERN.test(initialHtml ?? ''));
  const editor = useArabDevEditor({
    content: initialHtml,
    placeholder: t('editor.bodyPlaceholder'),
    label: t('editor.bodyLabel'),
    onChange: (html) => {
      setMarkdownHint(RAW_MARKDOWN_PATTERN.test(html));
      onHtmlChange(html);
    },
  });
  return (
    <div
      className="u-border-1 u-border-radius-4 u-bgcolor-paper"
      style={{ borderColor: contentError ? 'var(--ad-error)' : 'var(--ad-border)' }}
    >
      <InputBase
        value={title}
        onChange={(event) => onTitleChange(event.target.value)}
        placeholder={t('editor.titlePlaceholder')}
        fullWidth
        multiline
        slotProps={{ input: { 'aria-label': t('editor.titleLabel'), maxLength: 200, dir: 'auto' } }}
        className="u-px-16 u-sm-px-24 u-pt-20 u-pb-12 u-font-weight-700 u-font-size-1-5rem u-sm-font-size-1-875rem u-line-height-1-35"
        style={{ fontFamily: headingFont }}
      />
      {editor && (
        <div className="u-position-sticky u-z-index-2" style={{ top: layout.appBarHeight }}>
          <EditorToolbar editor={editor} />
        </div>
      )}
      {markdownHint && (
        <Alert severity="info" className="u-mx-16 u-sm-mx-24 u-mt-12">
          {t('arabdev2.markdownPasteHint')}
        </Alert>
      )}
      <div className="ad-prose u-px-16 u-sm-px-24 u-py-16">
        <EditorContent editor={editor} />
      </div>
      {contentError && (
        <div role="alert" className="u-px-24 u-pb-12 u-color-error u-font-size-0-875rem">
          {contentError}
        </div>
      )}
    </div>
  );
}
