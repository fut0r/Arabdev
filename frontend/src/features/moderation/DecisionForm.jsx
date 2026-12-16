import {
  Button,
  Checkbox,
  FormControlLabel,
  FormHelperText,
  FormLabel,
  MenuItem,
  Radio,
  RadioGroup,
  Select,
  Stack,
  TextField,
  Icon,
} from '@/ui';

import { useMutation } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/api/errors';
import { moderationApi } from '@/api/moderation';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useNotify } from '@/components/Notifier';
import { useInvalidateModeration } from './useInvalidateModeration';
const RESTRICT_DAYS = [1, 3, 7, 30, 90, 365];
const MAX_NOTE = 500;
export function DecisionForm({ item, onDecided }) {
  const { t } = useTranslation();
  const notify = useNotify();
  const invalidate = useInvalidateModeration();
  const actionLabelId = useId();
  const [removePost, setRemovePost] = useState(false);
  const [authorAction, setAuthorAction] = useState('none');
  const [days, setDays] = useState(7);
  const [note, setNote] = useState('');
  const [confirming, setConfirming] = useState(false);
  const canActOnAuthor = Boolean(item.author) && !item.author?.is_admin && !item.author?.suspended;
  const acting = removePost || authorAction !== 'none';
  const mutation = useMutation({
    mutationFn: (dismiss) =>
      moderationApi.decide(item.case_id, {
        remove_post: dismiss ? false : removePost,
        author_action: dismiss ? 'none' : authorAction,
        restrict_days: days,
        note: note.trim() || null,
      }),
    onSuccess: () => {
      setConfirming(false);
      notify(t('moderation.decided'));
      invalidate();
      onDecided();
    },
    onError: (error) => {
      setConfirming(false);
      notify(errorMessage(error, t), 'error');
    },
  });
  return (
    <div className="u-mt-16 u-p-16 u-border-1 u-border-color-border u-border-radius-4">
      <h3 className="ad-subtitle2 u-font-weight-700 u-mb-8">{t('moderation.decisionTitle')}</h3>
      {item.post && (
        <>
          <FormControlLabel
            control={<Checkbox checked={removePost} onChange={(event) => setRemovePost(event.target.checked)} />}
            label={t('moderation.removePost')}
          />
          <FormHelperText className="u-mt-neg-6 u-mb-12 u-mx-0">{t('moderation.removePostHelp')}</FormHelperText>
        </>
      )}

      <FormLabel id={actionLabelId} className="u-font-weight-700 u-font-size-0-875rem">
        {t('moderation.authorAction')}
      </FormLabel>
      {item.author?.is_admin && <FormHelperText className="u-mx-0">{t('moderation.authorIsModerator')}</FormHelperText>}
      <RadioGroup
        aria-labelledby={actionLabelId}
        value={authorAction}
        onChange={(event) => setAuthorAction(event.target.value)}
      >
        <FormControlLabel value="none" control={<Radio size="small" />} label={t('moderation.actionNone')} />
        <Stack direction="row" spacing={1} className="u-align-items-center u-flex-wrap-wrap">
          <FormControlLabel
            value="restrict"
            control={<Radio size="small" />}
            label={t('moderation.actionRestrict')}
            disabled={!canActOnAuthor}
            className="u-mr-0"
          />
          <Select
            size="small"
            value={days}
            onChange={(event) => {
              setDays(Number(event.target.value));
              setAuthorAction('restrict');
            }}
            disabled={!canActOnAuthor}
            inputProps={{ 'aria-label': t('moderation.actionRestrict') }}
            className="u-min-width-120"
          >
            {RESTRICT_DAYS.map((value) => (
              <MenuItem key={value} value={value}>
                {t('moderation.days', { count: value })}
              </MenuItem>
            ))}
          </Select>
        </Stack>
        <FormControlLabel
          value="suspend"
          control={<Radio size="small" />}
          label={t('moderation.actionSuspend')}
          disabled={!canActOnAuthor}
        />
        <FormHelperText className="u-mt-neg-4 u-mx-0">{t('moderation.actionSuspendHelp')}</FormHelperText>
      </RadioGroup>

      <TextField
        label={t('moderation.note')}
        helperText={`${t('moderation.noteHelp')} ${t('common.characters', { count: note.length, max: MAX_NOTE })}`}
        value={note}
        onChange={(event) => setNote(event.target.value.slice(0, MAX_NOTE))}
        multiline
        minRows={2}
        fullWidth
        className="u-mt-16"
      />

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} className="u-mt-16 u-justify-content-flex-end">
        <Button
          variant="outlined"
          color="inherit"
          startIcon={<Icon name="shield" />}
          onClick={() => mutation.mutate(true)}
          loading={mutation.isPending && !confirming}
          disabled={mutation.isPending}
        >
          {t('moderation.dismiss')}
        </Button>
        <Button
          variant="contained"
          color="error"
          startIcon={<Icon name="shield" />}
          onClick={() => setConfirming(true)}
          disabled={!acting || mutation.isPending}
        >
          {t('moderation.apply')}
        </Button>
      </Stack>

      <ConfirmDialog
        open={confirming}
        title={t('moderation.confirmTitle')}
        description={t('moderation.confirmBody')}
        confirmLabel={t('moderation.apply')}
        pending={mutation.isPending}
        onClose={() => setConfirming(false)}
        onConfirm={() => mutation.mutate(false)}
      />
    </div>
  );
}
