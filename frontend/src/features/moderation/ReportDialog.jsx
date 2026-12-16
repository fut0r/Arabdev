import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControl,
  FormControlLabel,
  FormLabel,
  Radio,
  RadioGroup,
  TextField,
} from '@/ui';

import { useMutation } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/api/errors';
import { reportsApi } from '@/api/moderation';
import { useNotify } from '@/components/Notifier';
import { REPORT_REASONS } from '@/types/api';
const MAX_DETAILS = 1000;
/** Asks why a post should be reviewed. The author is told it was reported, never by whom. */
export function ReportDialog({ postId, open, onClose }) {
  const { t } = useTranslation();
  const notify = useNotify();
  const titleId = useId();
  const reasonLabelId = useId();
  const [reason, setReason] = useState(null);
  const [details, setDetails] = useState('');
  const close = () => {
    onClose();
    setReason(null);
    setDetails('');
  };
  const mutation = useMutation({
    mutationFn: () => reportsApi.report(postId, reason, details.trim() || null),
    onSuccess: (ack) => {
      notify(
        ack.already_reported ? t('report.alreadySent') : t('report.sent'),
        ack.already_reported ? 'info' : 'success',
      );
      close();
    },
    onError: (error) => notify(errorMessage(error, t), 'error'),
  });
  return (
    <Dialog
      open={open}
      onClose={mutation.isPending ? undefined : close}
      aria-labelledby={titleId}
      maxWidth="xs"
      fullWidth
      onClick={(event) => event.stopPropagation()}
    >
      <DialogTitle id={titleId} className="u-font-family-font-heading u-font-weight-600">
        {t('report.title')}
      </DialogTitle>
      <DialogContent>
        <DialogContentText className="u-mb-16">{t('report.intro')}</DialogContentText>
        <FormControl component="fieldset" fullWidth>
          <FormLabel id={reasonLabelId} className="u-font-weight-700 u-mb-4">
            {t('report.reasonLabel')}
          </FormLabel>
          <RadioGroup
            aria-labelledby={reasonLabelId}
            value={reason ?? ''}
            onChange={(event) => setReason(event.target.value)}
          >
            {REPORT_REASONS.map((value) => (
              <FormControlLabel
                key={value}
                value={value}
                control={<Radio size="small" />}
                label={t(`report.reasons.${value}`)}
                className="u-my-neg-2"
              />
            ))}
          </RadioGroup>
        </FormControl>
        <TextField
          label={t('report.detailsLabel')}
          helperText={`${t('report.detailsHelp')} ${t('common.characters', { count: details.length, max: MAX_DETAILS })}`}
          value={details}
          onChange={(event) => setDetails(event.target.value.slice(0, MAX_DETAILS))}
          multiline
          minRows={2}
          maxRows={6}
          fullWidth
          className="u-mt-16"
        />
      </DialogContent>
      <DialogActions className="u-px-24 u-pb-20">
        <Button onClick={close} disabled={mutation.isPending} color="inherit">
          {t('common.cancel')}
        </Button>
        <Button
          onClick={() => mutation.mutate()}
          variant="contained"
          color="error"
          loading={mutation.isPending}
          disabled={!reason}
        >
          {t('report.submit')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
