import { CreateTab } from '@/create/CreateTab';
import { useI18n } from '@/i18n';
import { RequireLogin } from '@/ui/RequireLogin';

/** Create, a tab of its own: a new event or album (Audit #2, Issue 1). The app itself opens on your albums */
export default function NewTab() {
  const { t } = useI18n();
  return <RequireLogin title={t('Log in to create an event or album.')}><CreateTab /></RequireLogin>;
}
