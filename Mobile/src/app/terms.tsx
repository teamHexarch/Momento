import { useI18n } from '@/i18n';
import { WebPage } from '@/ui/WebPage';

export default function Terms() {
  const { t } = useI18n();
  return <WebPage path="/terms" title={t('Terms')} />;
}
