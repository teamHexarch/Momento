import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import * as SystemUI from 'expo-system-ui';
import { moonlight, shore, type Palette } from './tokens';
import { store } from '@/store';

export type ThemeChoice = 'light' | 'dark' | 'system';
type Theme = { c: Palette; choice: ThemeChoice; setChoice: (t: ThemeChoice) => void; toggle: () => void; still: boolean; setStill: (b: boolean) => void };

const Ctx = createContext<Theme | null>(null);

/** Light, dark or the phone's setting; kept between launches like the site's momento-theme */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [choice, setChoiceState] = useState<ThemeChoice>(() => (store.get('theme') as ThemeChoice) || 'system');
  const [still, setStillState] = useState<boolean>(() => store.get('still') === '1');
  const dark = choice === 'dark' || (choice === 'system' && system === 'dark');
  const c = dark ? moonlight : shore;

  useEffect(() => { SystemUI.setBackgroundColorAsync(c.paper).catch(() => {}); }, [c.paper]);

  const setChoice = useCallback((t: ThemeChoice) => { setChoiceState(t); store.set('theme', t); }, []);
  const toggle = useCallback(() => setChoice(dark ? 'light' : 'dark'), [dark, setChoice]);
  const setStill = useCallback((b: boolean) => { setStillState(b); store.set('still', b ? '1' : '0'); }, []);

  const value = useMemo(() => ({ c, choice, setChoice, toggle, still, setStill }), [c, choice, setChoice, toggle, still, setStill]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme(): Theme {
  const t = useContext(Ctx);
  if (!t) throw new Error('useTheme outside ThemeProvider');
  return t;
}
