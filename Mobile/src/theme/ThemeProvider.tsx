import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Appearance, StyleSheet, useColorScheme, View } from 'react-native';
import * as SystemUI from 'expo-system-ui';
import { useThemeChange, type From } from './themeChange';
import { moonlight, shore, type Palette } from './tokens';
import { store } from '@/store';

export type ThemeChoice = 'light' | 'dark' | 'system';
type Theme = {
  c: Palette; choice: ThemeChoice; toggle: () => void;
  /** `from`: where the finger was on the screen, for the new colours to spread from (iPhone) */
  setChoice: (t: ThemeChoice, from?: From) => void;
  /** Reduce motion: the app's own switch, or the phone's setting */
  still: boolean;
  /** true when the phone asks for it, so the app's switch can't turn it off */
  stillByPhone: boolean;
  setStill: (b: boolean) => void;
};

const Ctx = createContext<Theme | null>(null);

/** Light, dark or the phone's setting; kept between launches like the site's momento-theme */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [choice, setChoiceState] = useState<ThemeChoice>(() => (store.get('theme') as ThemeChoice) || 'system');
  const [stillChoice, setStillState] = useState<boolean>(() => store.get('still') === '1');
  const [stillByPhone, setStillByPhone] = useState(false);
  const still = stillChoice || stillByPhone;
  const target = choice === 'dark' || (choice === 'system' && system === 'dark');
  const { dark, change, view, onLayout, overlay } = useThemeChange(target, still);
  const c = dark ? moonlight : shore;

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setStillByPhone).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setStillByPhone);
    return () => sub.remove();
  }, []);
  useEffect(() => { SystemUI.setBackgroundColorAsync(c.ground).catch(() => {}); }, [c.ground]);

  const setChoice = useCallback((t: ThemeChoice, from?: From) => {
    store.set('theme', t);
    change(() => setChoiceState(t), t === 'dark' || (t === 'system' && Appearance.getColorScheme() === 'dark'), from);
  }, [change]);
  const toggle = useCallback(() => setChoice(target ? 'light' : 'dark'), [target, setChoice]);
  const setStill = useCallback((b: boolean) => { setStillState(b); store.set('still', b ? '1' : '0'); }, []);

  const value = useMemo(() => ({ c, choice, setChoice, toggle, still, stillByPhone, setStill }), [c, choice, setChoice, toggle, still, stillByPhone, setStill]);
  return (
    <Ctx.Provider value={value}>
      <View style={styles.fill}>
        <View ref={view} onLayout={onLayout} collapsable={false} style={[styles.fill, { backgroundColor: c.ground }]}>{children}</View>
        {overlay}
      </View>
    </Ctx.Provider>
  );
}

export function useTheme(): Theme {
  const t = useContext(Ctx);
  if (!t) throw new Error('useTheme outside ThemeProvider');
  return t;
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
