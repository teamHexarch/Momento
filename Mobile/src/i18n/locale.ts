/**
 * The locale dates and times are written in (Audit #2 Issue 23): the app's language, not only the phone's, so an
 * Arabic page doesn't show "12 Dec" in English. When the phone speaks that language too, its own regional style is kept
 * (en-GB writes 12 Dec, en-US Dec 12). Digits stay 0 to 9, as every other number in the app (counts, codes) is.
 * No imports here: the tests read this file with plain Node.
 */
const TAGS: Record<string, string> = {
  en: 'en', zh: 'zh-CN', hi: 'hi-IN', es: 'es', ar: 'ar', fr: 'fr', bn: 'bn-IN', pt: 'pt-BR', ru: 'ru', ur: 'ur-PK', yue: 'zh-HK', id: 'id-ID',
};

export function dateLocale(lang: string, phoneTags: readonly string[]): string {
  // Cantonese is written zh-HK; the phone's own Hong Kong or Macau style still wins
  const base = lang === 'yue' ? 'zh' : lang;
  const phone = phoneTags.find((tag) => {
    const t = tag.toLowerCase();
    if (!t.startsWith(base + '-') && t !== base) return false;
    if (lang === 'yue') return /-(hk|mo)\b|hant/.test(t);
    if (lang === 'zh') return !/-(hk|mo)\b/.test(t);
    return true;
  });
  // a tag may already carry its own extensions (…-u-nu-arab): those give way to ours
  const tag = (phone ?? TAGS[lang] ?? 'en').split(/-u-|-x-/i)[0];
  return `${tag}-u-nu-latn`;
}
