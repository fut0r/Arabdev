import { useEffect, useId, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import TagPicker from 'rsuite/TagPicker';
import { Icon } from '@/ui/Icon';
import './tags.css';

function Caret() {
  return <Icon name="menu-down" />;
}

export function TagField({ options, value, onChange, limit }) {
  const { t } = useTranslation();
  const id = useId();
  const picker = useRef(null);
  const full = value.length >= limit;
  const choices = useMemo(() => {
    const selected = new Set(value.map((tag) => tag.toLowerCase()));
    return options.filter((tag) => !selected.has(tag.toLowerCase())).map((tag) => ({ value: tag, label: '#' + tag }));
  }, [options, value]);

  useEffect(() => {
    if (full) picker.current?.close();
    else if (document.activeElement?.id === id) picker.current?.open();
  }, [full, id]);

  function removeTag(event, tag) {
    event.stopPropagation();
    onChange(value.filter((item) => item !== tag));
    document.getElementById(id)?.focus();
  }

  function handleKeyDown(event) {
    if (event.target.id !== id || event.nativeEvent.isComposing) return;
    if (event.key === 'Enter') event.preventDefault();
    if (event.key === ',' && !event.target.value.trim()) {
      event.preventDefault();
      event.stopPropagation();
    }
    if (event.key === 'Backspace' && full) {
      event.preventDefault();
      onChange(value.slice(0, -1));
    }
  }

  return (
    <div className="ad-tag-field" onKeyDownCapture={handleKeyDown}>
      <label className="ad-field-label" id={id + '-label'} htmlFor={id}>
        {t('editor.tags')}
      </label>
      <TagPicker
        ref={picker}
        id={id}
        aria-labelledby={id + '-label'}
        aria-describedby={id + '-help'}
        data={choices}
        value={value}
        onChange={(tags) => onChange((tags ?? []).map((tag) => tag.replaceAll('،', ',')))}
        block
        creatable={!full}
        readOnly={full}
        toggleAs="div"
        trigger={['Enter', 'Comma']}
        disabledItemValues={value}
        placeholder={t('editor.tagsPlaceholder')}
        cleanable={false}
        caretAs={Caret}
        placement="autoVerticalStart"
        popupClassName="ad-tag-options"
        listboxMaxHeight={230}
        locale={{ noResultsText: t('editor.tagsHelp'), createOption: t('editor.addTag') }}
        renderOption={(label) => <bdi>{label}</bdi>}
        renderValue={(tags) =>
          tags.map((tag) => (
            <button
              key={tag}
              className="ad-tag-remove"
              type="button"
              onClick={(event) => removeTag(event, tag)}
              onKeyDown={(event) => event.stopPropagation()}
              aria-label={t('common.remove') + ' ' + tag}
            >
              <bdi>#{tag}</bdi>
              <Icon name="times" />
            </button>
          ))
        }
      />
      <div className="ad-field-help" id={id + '-help'} aria-live="polite">
        {full ? t('editor.tagsLimit') : t('editor.tagsHelp')}{' '}
        <bdi>
          ({value.length}/{limit})
        </bdi>
      </div>
    </div>
  );
}
