import { Button } from '@/ui';

import { useTranslation } from 'react-i18next';
import { Link as RouterLink } from 'react-router';
import { PageHeader, Surface } from '@/components/common';
import { useCurrentUser } from '@/features/auth/AuthProvider';
import { ProfileEditor } from '@/features/profile/ProfileEditor';
import { useSeo } from '@/utils/seo';
export default function EditProfilePage() {
  const { t } = useTranslation();
  const user = useCurrentUser();
  useSeo({ title: t('editProfile.title'), noindex: true });
  return (
    <Surface className="u-max-width-760">
      <PageHeader
        title={t('editProfile.title')}
        action={
          <Button component={RouterLink} to={`/u/${user.username}`} color="inherit" variant="outlined">
            {t('editProfile.viewProfile')}
          </Button>
        }
      />
      <div className="u-p-16 u-sm-p-24">
        <ProfileEditor />
      </div>
    </Surface>
  );
}
