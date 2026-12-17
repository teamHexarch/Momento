import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { I18nManager } from 'react-native';
import { getLocales } from 'expo-localization';
import { reloadAppAsync } from 'expo';
import { store } from '@/store';
import { dateLocale as localeFor } from './locale';
import zh from './generated/zh.json';
import hi from './generated/hi.json';
import es from './generated/es.json';
import ar from './generated/ar.json';
import fr from './generated/fr.json';
import bn from './generated/bn.json';
import pt from './generated/pt.json';
import ru from './generated/ru.json';
import ur from './generated/ur.json';
import yue from './generated/yue.json';
import id from './generated/id.json';

/** The website's 12 languages (Client/public/assets/i18n.js), in its order */
export const LANGS = [
  { code: 'en', name: 'English', en: 'English' },
  { code: 'zh', name: '中文（普通话）', en: 'Mandarin Chinese' },
  { code: 'hi', name: 'हिन्दी', en: 'Hindi' },
  { code: 'es', name: 'Español', en: 'Spanish' },
  { code: 'ar', name: 'العربية', en: 'Arabic' },
  { code: 'fr', name: 'Français', en: 'French' },
  { code: 'bn', name: 'বাংলা', en: 'Bengali' },
  { code: 'pt', name: 'Português', en: 'Portuguese' },
  { code: 'ru', name: 'Русский', en: 'Russian' },
  { code: 'ur', name: 'اردو', en: 'Urdu' },
  { code: 'yue', name: '粵語（廣東話）', en: 'Cantonese' },
  { code: 'id', name: 'Bahasa Indonesia', en: 'Indonesian' },
] as const;
export type Lang = (typeof LANGS)[number]['code'];
const DICTS: Record<Exclude<Lang, 'en'>, Record<string, string>> = { zh, hi, es, ar, fr, bn, pt, ru, ur, yue, id };
const RTL = new Set<Lang>(['ar', 'ur']);
/** The screen to open after a language change restarted the app (see setLang and takeResume) */
const RESUME = 'resume-after-language';

/** The screen a language change asked to come back to after restarting, once */
export function takeResume(): string | null {
  const to = store.get(RESUME);
  if (to) store.remove(RESUME);
  return to && to.startsWith('/') ? to : null;
}

/** The phone's language when it's one of ours (zh-Hant-HK → Cantonese), otherwise English */
function phoneLang(): Lang {
  for (const l of getLocales()) {
    const tag = (l.languageTag || '').toLowerCase();
    if (tag.startsWith('zh') && /hk|mo|yue/.test(tag)) return 'yue';
    const code = (l.languageCode || '').toLowerCase();
    if (LANGS.some((x) => x.code === code)) return code as Lang;
  }
  return 'en';
}

/** Fill placeholders: %1 %2 numbers, $1 $2 words, in the order given */
export function fill(text: string, values: (string | number)[]): string {
  return text.replace(/[%$](\d)/g, (m, n) => {
    const v = values[Number(n) - 1];
    return v === undefined ? m : String(v);
  });
}

let current: Lang = 'en';
let phoneTags: string[] | null = null;
/** The locale dates and times are written in: the app's language, the phone's regional style (see locale.ts) */
export function dateLocale(): string {
  phoneTags ??= getLocales().map((l) => l.languageTag || '').filter(Boolean);
  return localeFor(current, phoneTags);
}
/** Translate an English phrase (the website's phrase list is the key). Usable outside components too */
export function t(en: string, ...values: (string | number)[]): string {
  const dict = current === 'en' ? null : DICTS[current];
  return fill(dict?.[en] ?? en, values);
}

type I18n = { lang: Lang; setLang: (l: Lang, stayOn?: string) => void; t: typeof t; rtl: boolean };
const Ctx = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    const saved = store.get('lang') as Lang | null;
    current = saved && LANGS.some((l) => l.code === saved) ? saved : phoneLang();
    return current;
  });
  /** `stayOn`: the screen to open again when the change restarts the app, so every change leaves them where they were */
  const setLang = useCallback((l: Lang, stayOn?: string) => {
    const wasRtl = RTL.has(current);
    current = l;
    store.set('lang', l);
    setLangState(l);
    // Right-to-left needs a restart to flip the layout (Arabic, Urdu)
    if (wasRtl !== RTL.has(l)) {
      I18nManager.allowRTL(RTL.has(l));
      I18nManager.forceRTL(RTL.has(l));
      if (stayOn) store.set(RESUME, stayOn);
      reloadAppAsync('language').catch(() => {});
    }
  }, []);
  const value = useMemo(() => ({ lang, setLang, t, rtl: RTL.has(lang) }), [lang, setLang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Re-renders when the language changes */
export function useI18n(): I18n {
  const v = useContext(Ctx);
  if (!v) throw new Error('useI18n outside I18nProvider');
  return v;
}
