import { useEffect, useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import Animated, { useAnimatedRef, useScrollOffset } from 'react-native-reanimated';
import { useAccount } from '@/auth/AccountProvider';
import { store } from '@/store';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { useBackdropScroll } from '@/ui/Backdrop';
import { homeTop, useBarSpace } from '@/ui/bars';
import { GuestHome, HOME_PAD, type Phase } from './GuestHome';
import { Intro } from './Intro';
import { MyHome, useHome } from './MyHome';
import { PageScroll } from './scroll';

/**
 * Home, the tab the app opens on. Signed in (with the email confirmed): your own Home, what's on and what's new.
 * Otherwise what someone new can do (GuestHome).
 * While the first account check runs it stays empty, so a signed-in person never sees the welcome flash past.
 */
export default function HomeScreen() {
  const focused = useIsFocused();
  const { c } = useTheme();
  const { user } = useAccount();
  const signedIn = !!user && user.emailVerified !== false;
  const home = useHome(signedIn && user ? user.id : null);
  const backdrop = useBackdropScroll();
  const ref = useAnimatedRef<Animated.ScrollView>();
  const scroll = useScrollOffset(ref);
  const bars = useBarSpace();
  useEffect(() => {
    homeTop.current = () => ref.current?.scrollTo({ y: 0, animated: true });
    return () => { homeTop.current = null; };
  }, [ref]);
  const [phase, setPhase] = useState<Phase>(() => (store.get('intro') ? null : 'hold'));
  const [opening, setOpening] = useState(() => phase === 'hold');
  // the opening belongs to the welcome: once someone is signed in it's over, even if it was cut short
  if (signedIn && (phase !== null || opening)) { setPhase(null); setOpening(false); }
  return (
    <PageScroll.Provider value={scroll}>
      <View style={styles.fill}>
        <Animated.ScrollView
          ref={ref} {...backdrop} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingTop: bars.top + (signedIn ? space[4] : HOME_PAD.top), paddingBottom: bars.bottom + (signedIn ? 24 : HOME_PAD.bottom) }}
          refreshControl={signedIn ? (
            <RefreshControl refreshing={home.refreshing} onRefresh={home.refresh} tintColor={c.ink3} colors={[c.tide]} progressBackgroundColor={c.print} progressViewOffset={bars.top} />
          ) : undefined}
        >
          {user === undefined ? null : user && signedIn ? (
            <MyHome name={user.name} data={home.data} failed={home.failed} retry={home.refresh} />
          ) : (
            <GuestHome phase={phase} />
          )}
        </Animated.ScrollView>
        {opening && focused && !signedIn && <Intro onLand={() => setPhase('land')} onDone={() => setPhase(null)} onGone={() => setOpening(false)} />}
      </View>
    </PageScroll.Provider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
