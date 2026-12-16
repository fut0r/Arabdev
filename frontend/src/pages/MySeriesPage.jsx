import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField } from '@/ui';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { useTranslation } from 'react-i18next';
import { communityApi } from '@/api/community';
import { errorMessage } from '@/api/errors';
import { PageHeader, Surface, ErrorState } from '@/components/common';
import { LoadingState } from '@/components/LoadingState';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useNotify } from '@/components/Notifier';
import { useSeo } from '@/utils/seo';
export default function MySeriesPage() {
  const { t } = useTranslation();
  const client = useQueryClient();
  const notify = useNotify();
  const query = useQuery({ queryKey: ['own-series'], queryFn: communityApi.ownSeries });
  const [editing, setEditing] = useState(null);
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  useSeo({ title: t('community.mySeries'), noindex: true });
  const refresh = () => {
    void client.invalidateQueries({ queryKey: ['own-series'] });
    void client.invalidateQueries({ queryKey: ['series'] });
    void client.invalidateQueries({ queryKey: ['browse'] });
    setOpen(false);
    setDeleting(null);
  };
  const save = useMutation({
    mutationFn: () => communityApi.saveSeries(title.trim(), description.trim(), editing?.id),
    onSuccess: refresh,
    onError: (e) => notify(errorMessage(e, t), 'error'),
  });
  const remove = useMutation({
    mutationFn: () => communityApi.deleteSeries(deleting.id),
    onSuccess: refresh,
    onError: (e) => notify(errorMessage(e, t), 'error'),
  });
  return (
    <Surface>
      <PageHeader title={t('community.mySeries')} />
      <Stack spacing={2} className="u-p-16">
        <Button
          variant="contained"
          onClick={() => {
            setEditing(null);
            setTitle('');
            setDescription('');
            setOpen(true);
          }}
        >
          {t('community.createSeries')}
        </Button>
        {query.isPending ? (
          <LoadingState />
        ) : query.isError ? (
          <ErrorState message={t('community.loadError')} onRetry={() => void query.refetch()} />
        ) : (
          query.data.map((s) => (
            <Stack key={s.id} spacing={1} className="u-p-16 u-border-1 u-border-color-border u-border-radius-4">
              <RouterLink className="ad-h4" to={`/series/${s.id}`}>
                {s.title}
              </RouterLink>
              <p className="ad-body1" dir="auto">
                {s.description}
              </p>
              <Stack direction="row">
                <Button
                  onClick={() => {
                    setEditing(s);
                    setTitle(s.title);
                    setDescription(s.description ?? '');
                    setOpen(true);
                  }}
                >
                  {t('common.edit')}
                </Button>
                <Button color="error" onClick={() => setDeleting(s)}>
                  {t('common.delete')}
                </Button>
              </Stack>
            </Stack>
          ))
        )}
      </Stack>
      <Dialog open={open} onClose={() => setOpen(false)} fullWidth>
        <DialogTitle>{t('community.series')}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} className="u-pt-8">
            <TextField
              label={t('community.seriesTitle')}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              slotProps={{ htmlInput: { maxLength: 120 } }}
            />
            <TextField
              multiline
              minRows={3}
              label={t('community.seriesDescription')}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              slotProps={{ htmlInput: { maxLength: 500 } }}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
          <Button disabled={!title.trim()} loading={save.isPending} onClick={() => save.mutate()}>
            {t('community.save')}
          </Button>
        </DialogActions>
      </Dialog>
      <ConfirmDialog
        open={Boolean(deleting)}
        title={t('common.delete')}
        description={t('community.deleteSeriesHelp')}
        confirmLabel={t('common.delete')}
        pending={remove.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={() => remove.mutate()}
      />
    </Surface>
  );
}
