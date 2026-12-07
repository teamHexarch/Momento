import { useI18n } from '@/i18n';
import { WebPage } from '@/ui/WebPage';

export default function Privacy() {
  const { t } = useI18n();
  return <WebPage path="/privacy" title={t('Privacy Policy')} />;
}
