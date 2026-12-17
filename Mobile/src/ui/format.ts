import { dateLocale, t } from '@/i18n';

/** "12 Dec 2026", in the app's language and the phone's own date style */
export function formatDate(value?: string | null): string {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatDateTime(value?: string | null): string {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString(dateLocale(), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

/** "Just now", "5 min ago", "3 h ago", "2 days ago", then the date */
export function timeAgo(value?: string | null): string {
  if (!value) return '';
  const ms = Date.now() - new Date(value).getTime();
  if (!Number.isFinite(ms)) return '';
  const min = Math.round(ms / 60000);
  if (min < 1) return t('Just now');
  if (min < 60) return t('%1 min ago', min);
  const h = Math.round(min / 60);
  if (h < 24) return t('%1 h ago', h);
  const d = Math.round(h / 24);
  if (d < 7) return d === 1 ? t('Yesterday') : t('%1 days ago', d);
  return formatDate(value);
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1073741824) return `${(n / 1048576).toFixed(1)} MB`;
  return `${(n / 1073741824).toFixed(2)} GB`;
}
