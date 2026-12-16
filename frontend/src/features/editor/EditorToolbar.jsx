import {
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  IconButton,
  ListItemIcon,
  Menu,
  MenuItem,
  Popover,
  Select,
  Stack,
  TextField,
  ToggleButton,
  Tooltip,
  Icon,
} from '@/ui';

import { useEditorState } from '@tiptap/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { displayFont, headingFont } from '@/theme/typography';
import { ALIGNMENTS, COLOR_OPTIONS, colorValue, FONT_OPTIONS, SIZE_OPTIONS } from './editorConfig';
function ToolButton({ label, active = false, disabled = false, onClick, children }) {
  return (
    <Tooltip title={label}>
      <span>
        <ToggleButton
          value={label}
          size="small"
          selected={active}
          disabled={disabled}
          onClick={onClick}
          aria-label={label}
          className="u-border-0 u-border-radius-4 u-width-34 u-height-34 u-color-muted"
        >
          {children}
        </ToggleButton>
      </span>
    </Tooltip>
  );
}
const Separator = () => <Divider orientation="vertical" flexItem className="u-mx-4 u-my-6" />;
function LinkDialog({ editor, open, onClose }) {
  const { t } = useTranslation();
  const [url, setUrl] = useState('');
  const [error, setError] = useState(null);
  const apply = () => {
    const value = url.trim();
    if (!value) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      onClose();
      return;
    }
    const href = /^(https?:|mailto:)/i.test(value) ? value : `https://${value}`;
    if (!URL.canParse(href)) {
      setError(t('errors.url_invalid'));
      return;
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href }).run();
    onClose();
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="xs"
      fullWidth
      slotProps={{
        transition: {
          onEnter: () => {
            setUrl(editor.getAttributes('link').href ?? '');
            setError(null);
          },
        },
      }}
    >
      <DialogTitle>{editor.isActive('link') ? t('editor.editLink') : t('editor.insertLink')}</DialogTitle>
      <DialogContent>
        <TextField
          autoFocus
          fullWidth
          label={t('editor.linkUrl')}
          placeholder="https://"
          value={url}
          error={Boolean(error)}
          helperText={error}
          onChange={(event) => setUrl(event.target.value)}
          onKeyDown={(event) => event.key === 'Enter' && (event.preventDefault(), apply())}
          slotProps={{ htmlInput: { dir: 'ltr', inputMode: 'url' } }}
          className="u-mt-8"
        />
      </DialogContent>
      <DialogActions className="u-px-24 u-pb-16">
        {editor.isActive('link') && (
          <Button
            color="error"
            onClick={() => {
              editor.chain().focus().extendMarkRange('link').unsetLink().run();
              onClose();
            }}
            className="u-margin-inline-end-auto"
          >
            {t('editor.removeLink')}
          </Button>
        )}
        <Button onClick={onClose} color="inherit">
          {t('common.cancel')}
        </Button>
        <Button onClick={apply} variant="contained">
          {t('common.save')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
function TableControl({ editor, inTable }) {
  const { t } = useTranslation();
  const [anchor, setAnchor] = useState(null);
  const [rows, setRows] = useState(3);
  const [cols, setCols] = useState(3);
  const [header, setHeader] = useState(true);
  const close = () => setAnchor(null);
  const run = (action) => () => {
    action();
    close();
  };
  return (
    <>
      <ToolButton
        label={t('editor.table')}
        active={inTable}
        onClick={(event) => setAnchor(anchor ? null : event.currentTarget)}
      >
        <Icon name="table" fontSize="small" />
      </ToolButton>
      {inTable ? (
        <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={close}>
          <MenuItem onClick={run(() => editor.chain().focus().addRowAfter().run())}>{t('editor.addRowAfter')}</MenuItem>
          <MenuItem onClick={run(() => editor.chain().focus().addColumnAfter().run())}>
            {t('editor.addColumnAfter')}
          </MenuItem>
          <Divider />
          <MenuItem onClick={run(() => editor.chain().focus().deleteRow().run())}>{t('editor.deleteRow')}</MenuItem>
          <MenuItem onClick={run(() => editor.chain().focus().deleteColumn().run())}>
            {t('editor.deleteColumn')}
          </MenuItem>
          <MenuItem onClick={run(() => editor.chain().focus().deleteTable().run())} className="u-color-error">
            {t('editor.deleteTable')}
          </MenuItem>
        </Menu>
      ) : (
        <Popover anchorEl={anchor} open={Boolean(anchor)} onClose={close}>
          <div className="u-p-16 u-width-240">
            <p className="ad-subtitle2 u-mb-12">{t('editor.insertTable')}</p>
            <Stack direction="row" spacing={1.5}>
              <TextField
                label={t('editor.rows')}
                type="number"
                size="small"
                value={rows}
                onChange={(event) => setRows(Math.min(20, Math.max(1, Number(event.target.value) || 1)))}
                slotProps={{ htmlInput: { min: 1, max: 20 } }}
              />
              <TextField
                label={t('editor.columns')}
                type="number"
                size="small"
                value={cols}
                onChange={(event) => setCols(Math.min(8, Math.max(1, Number(event.target.value) || 1)))}
                slotProps={{ htmlInput: { min: 1, max: 8 } }}
              />
            </Stack>
            <FormControlLabel
              control={<Checkbox checked={header} onChange={(event) => setHeader(event.target.checked)} size="small" />}
              label={<p className="ad-body2">{t('editor.withHeader')}</p>}
              className="u-mt-8"
            />
            <Button
              fullWidth
              variant="contained"
              className="u-mt-8"
              onClick={run(() => editor.chain().focus().insertTable({ rows, cols, withHeaderRow: header }).run())}
            >
              {t('editor.insertTable')}
            </Button>
          </div>
        </Popover>
      )}
    </>
  );
}
function ColorControl({ editor, current }) {
  const { t } = useTranslation();
  const [anchor, setAnchor] = useState(null);
  const choose = (value) => {
    if (value) editor.chain().focus().setColor(value).run();
    else editor.chain().focus().unsetColor().run();
    setAnchor(null);
  };
  return (
    <>
      <Tooltip title={t('editor.textColor')}>
        <IconButton
          size="small"
          aria-label={t('editor.textColor')}
          aria-haspopup="menu"
          onClick={(event) => setAnchor(event.currentTarget)}
          className="u-width-34 u-height-34 u-border-radius-4 u-flex-direction-column u-gap-0"
        >
          <Icon name="font" fontSize="small" style={{ color: current || 'var(--ad-muted)' }} />
          <div
            className="u-width-16 u-height-3 u-border-radius-4 u-mt-neg-3"
            style={{ backgroundColor: current || 'var(--ad-muted)' }}
          />
        </IconButton>
      </Tooltip>
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}>
        <MenuItem onClick={() => choose(null)} selected={!current}>
          <ListItemIcon>
            <div className="u-width-18 u-height-18 u-border-radius-50pct u-border-2 u-border-color-text" />
          </ListItemIcon>
          {t('editor.colorDefault')}
        </MenuItem>
        {COLOR_OPTIONS.map((option) => {
          const value = colorValue(option.name);
          return (
            <MenuItem key={option.name} onClick={() => choose(value)} selected={current === value}>
              <ListItemIcon>
                <div
                  className="u-width-18 u-height-18 u-border-radius-50pct u-border-1 u-border-color-border"
                  style={{ backgroundColor: value }}
                />
              </ListItemIcon>
              <span className="u-font-weight-700" style={{ color: value }}>
                {t(option.labelKey)}
              </span>
            </MenuItem>
          );
        })}
      </Menu>
    </>
  );
}

/** A compact, grouped toolbar. Scrolls horizontally on small screens rather than wrapping into rows. */
export function EditorToolbar({ editor }) {
  const { t } = useTranslation();
  const { direction } = usePreferences();
  const [linkOpen, setLinkOpen] = useState(false);
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      underline: e.isActive('underline'),
      strike: e.isActive('strike'),
      code: e.isActive('code'),
      block: e.isActive('heading', { level: 2 }) ? 'h2' : e.isActive('heading', { level: 3 }) ? 'h3' : 'p',
      bulletList: e.isActive('bulletList'),
      orderedList: e.isActive('orderedList'),
      blockquote: e.isActive('blockquote'),
      codeBlock: e.isActive('codeBlock'),
      link: e.isActive('link'),
      table: e.isActive('table'),
      fontFamily: e.getAttributes('textStyle').fontFamily ?? '',
      fontSize: e.getAttributes('textStyle').fontSize ?? '',
      color: e.getAttributes('textStyle').color ?? '',
      align: ALIGNMENTS.find((alignment) => e.isActive({ textAlign: alignment })) ?? null,
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });
  const chain = () => editor.chain().focus();
  const startIcon =
    direction === 'rtl' ? <Icon name="align-right" fontSize="small" /> : <Icon name="align-left" fontSize="small" />;
  const endIcon =
    direction === 'rtl' ? <Icon name="align-left" fontSize="small" /> : <Icon name="align-right" fontSize="small" />;
  const alignIcons = {
    start: startIcon,
    center: <Icon name="align-center" fontSize="small" />,
    end: endIcon,
    justify: <Icon name="align-justify" fontSize="small" />,
  };
  const alignLabels = {
    start: t('editor.alignStart'),
    center: t('editor.alignCenter'),
    end: t('editor.alignEnd'),
    justify: t('editor.alignJustify'),
  };
  return (
    <div
      role="toolbar"
      aria-label={t('editor.toolbar')}
      className="u-display-flex u-align-items-center u-gap-2 u-px-8 u-py-6 u-overflow-x-auto u-scrollbar-width-thin u-border-bottom-1 u-border-color-border u-bgcolor-paper"
    >
      <ToolButton label={t('editor.undo')} disabled={!state.canUndo} onClick={() => chain().undo().run()}>
        <Icon name="undo" fontSize="small" style={{ transform: direction === 'rtl' ? 'scaleX(-1)' : undefined }} />
      </ToolButton>
      <ToolButton label={t('editor.redo')} disabled={!state.canRedo} onClick={() => chain().redo().run()}>
        <Icon name="repeat" fontSize="small" style={{ transform: direction === 'rtl' ? 'scaleX(-1)' : undefined }} />
      </ToolButton>
      <Separator />

      <Select
        size="small"
        value={state.block}
        onChange={(event) => {
          const value = event.target.value;
          if (value === 'p') chain().setParagraph().run();
          else
            chain()
              .setHeading({ level: value === 'h2' ? 2 : 3 })
              .run();
        }}
        inputProps={{ 'aria-label': t('editor.blockType') }}
        className="u-min-width-116"
      >
        <MenuItem value="p">{t('editor.paragraph')}</MenuItem>
        <MenuItem value="h2" className="u-font-weight-700" style={{ fontFamily: headingFont }}>
          {t('editor.heading2')}
        </MenuItem>
        <MenuItem value="h3" className="u-font-weight-600" style={{ fontFamily: headingFont }}>
          {t('editor.heading3')}
        </MenuItem>
      </Select>
      <Select
        size="small"
        value={state.fontFamily}
        displayEmpty
        onChange={(event) => {
          const value = event.target.value;
          if (value) chain().setFontFamily(value).run();
          else chain().unsetFontFamily().run();
        }}
        inputProps={{ 'aria-label': t('editor.font') }}
        className="u-min-width-124 u-mx-4"
      >
        <MenuItem value="">{t('editor.fontDefault')}</MenuItem>
        {FONT_OPTIONS.map((font) => (
          <MenuItem
            key={font}
            value={font}
            style={{ fontFamily: font === 'Anton' ? displayFont : font === 'Alexandria' ? headingFont : undefined }}
          >
            {font}
          </MenuItem>
        ))}
      </Select>
      <Select
        size="small"
        value={state.fontSize}
        displayEmpty
        onChange={(event) => {
          const value = event.target.value;
          if (value) chain().setFontSize(value).run();
          else chain().unsetFontSize().run();
        }}
        inputProps={{ 'aria-label': t('editor.fontSize') }}
        renderValue={(value) => (value ? value.replace('px', '') : t('editor.fontSize'))}
        className="u-min-width-86"
      >
        <MenuItem value="">{t('editor.sizeDefault')}</MenuItem>
        {SIZE_OPTIONS.map((size) => (
          <MenuItem key={size} value={size} dir="ltr">
            {size.replace('px', '')}
          </MenuItem>
        ))}
      </Select>
      <Separator />

      <ToolButton label={t('editor.bold')} active={state.bold} onClick={() => chain().toggleBold().run()}>
        <Icon name="bold" fontSize="small" />
      </ToolButton>
      <ToolButton label={t('editor.italic')} active={state.italic} onClick={() => chain().toggleItalic().run()}>
        <Icon name="italic" fontSize="small" />
      </ToolButton>
      <ToolButton
        label={t('editor.underline')}
        active={state.underline}
        onClick={() => chain().toggleUnderline().run()}
      >
        <Icon name="underline" fontSize="small" />
      </ToolButton>
      <ToolButton label={t('editor.strike')} active={state.strike} onClick={() => chain().toggleStrike().run()}>
        <Icon name="strikethrough" fontSize="small" />
      </ToolButton>
      <ToolButton label={t('editor.inlineCode')} active={state.code} onClick={() => chain().toggleCode().run()}>
        <Icon name="code" fontSize="small" />
      </ToolButton>
      <ColorControl editor={editor} current={state.color} />
      <Separator />

      {ALIGNMENTS.map((alignment) => (
        <ToolButton
          key={alignment}
          label={alignLabels[alignment]}
          active={state.align === alignment}
          onClick={() =>
            state.align === alignment ? chain().unsetTextAlign().run() : chain().setTextAlign(alignment).run()
          }
        >
          {alignIcons[alignment]}
        </ToolButton>
      ))}
      <Separator />

      <ToolButton
        label={t('editor.bulletList')}
        active={state.bulletList}
        onClick={() => chain().toggleBulletList().run()}
      >
        <Icon name="list-ul" fontSize="small" style={{ transform: direction === 'rtl' ? 'scaleX(-1)' : undefined }} />
      </ToolButton>
      <ToolButton
        label={t('editor.orderedList')}
        active={state.orderedList}
        onClick={() => chain().toggleOrderedList().run()}
      >
        <Icon name="list-ol" fontSize="small" style={{ transform: direction === 'rtl' ? 'scaleX(-1)' : undefined }} />
      </ToolButton>
      <ToolButton label={t('editor.quote')} active={state.blockquote} onClick={() => chain().toggleBlockquote().run()}>
        <Icon name="quote-left" fontSize="small" />
      </ToolButton>
      <ToolButton
        label={t('editor.codeBlock')}
        active={state.codeBlock}
        onClick={() => chain().toggleCodeBlock().run()}
      >
        <Icon name="file-code-o" fontSize="small" />
      </ToolButton>
      <ToolButton label={t('editor.link')} active={state.link} onClick={() => setLinkOpen(true)}>
        <Icon name="link" fontSize="small" />
      </ToolButton>
      <TableControl editor={editor} inTable={state.table} />

      <LinkDialog editor={editor} open={linkOpen} onClose={() => setLinkOpen(false)} />
    </div>
  );
}
