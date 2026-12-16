import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { InfoPage, InfoSections } from '@/features/info/InfoPage';
import { inspectText, sample } from '@/features/tools/bidi';
import { Button } from '@/ui';
import { useSeo } from '@/utils/seo';
import './bidi.css';

export default function BidiPage() {
  const { t } = useTranslation();
  const [value, setValue] = useState('');
  const [copy, setCopy] = useState('');
  const input = useRef(null);
  const { matches, visible } = inspectText(value);
  useSeo({ title: t('bidi.metaTitle'), description: t('bidi.metaDescription'), canonical: '/tools/bidi' });

  function edit(next) {
    setValue(next);
    setCopy('');
  }
  function selectMark(offset) {
    input.current.focus();
    input.current.setSelectionRange(offset, offset + 1);
  }
  async function copyPreview() {
    try {
      await navigator.clipboard.writeText(visible);
      setCopy('bidi.copied');
    } catch {
      setCopy('bidi.failed');
    }
  }

  return (
    <InfoPage title={t('bidi.title')} lead={t('bidi.lead')}>
      <section className="bidi-tool" aria-labelledby="bidi-input-label">
        <div className="bidi-actions">
          <label id="bidi-input-label" htmlFor="bidi-input">
            {t('bidi.label')}
          </label>
          {!value && (
            <Button onClick={() => edit(sample)} variant="outlined">
              {t('bidi.example')}
            </Button>
          )}
          {value && (
            <Button
              onClick={() => {
                edit('');
                input.current.focus();
              }}
            >
              {t('bidi.reset')}
            </Button>
          )}
        </div>
        <textarea
          id="bidi-input"
          ref={input}
          value={value}
          onChange={(e) => edit(e.target.value)}
          placeholder={t('bidi.placeholder')}
          rows={5}
          maxLength={20000}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          dir="auto"
          aria-describedby="bidi-local"
        />
        <p id="bidi-local">{t('bidi.local')}</p>
        <strong role="status">
          {value && (matches.length ? t('bidi.found', { count: matches.length }) : t('bidi.clean'))}
        </strong>
        {matches.length > 0 && (
          <>
            <p>{t('bidi.results')}</p>
            <div className="bidi-marks">
              {matches.slice(0, 50).map(({ name, hex, line, column, offset }) => (
                <button key={offset} type="button" onClick={() => selectMark(offset)}>
                  <bdi dir="ltr">
                    {name} · U+{hex}
                  </bdi>
                  <span>{t('bidi.loc', { line, column })}</span>
                </button>
              ))}
            </div>
            {matches.length > 50 && <p>{t('bidi.limit')}</p>}
            <div className="bidi-actions">
              <h2>{t('bidi.output')}</h2>
              <Button variant="outlined" onClick={copyPreview}>
                {t('bidi.copy')}
              </Button>
            </div>
            <textarea aria-label={t('bidi.output')} dir="ltr" rows={4} readOnly value={visible} />
            <span role="status">{copy && t(copy)}</span>
          </>
        )}
      </section>
      <InfoSections sections={t('bidi.sections', { returnObjects: true })} />
    </InfoPage>
  );
}
