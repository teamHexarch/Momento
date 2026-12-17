import { useEffect, useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';
import { router, useIsFocused } from 'expo-router';
import Animated, { useAnimatedRef, useScrollOffset } from 'react-native-reanimated';
import { useAccount } from '@/auth/AccountProvider';
import { useI18n } from '@/i18n';
import { store } from '@/store';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { useBackdropScroll } from '@/ui/Backdrop';
import { homeTop, useBarSpace } from '@/ui/bars';
import { Button } from '@/ui/Button';
import { Hero, type Phase } from './Hero';
import { Intro } from './Intro';
import { LockedHome } from './LockedHome';
import { MyHome, useHome } from './MyHome';
import { PageScroll } from './scroll';
import { go } from '@/ui/bubble';

/**
 * Home, the tab the app opens on. Signed in (with the email confirmed): your own Home, what's on and what's new.
 * Otherwise a short welcome: the website's hero (with How it works as a pop-up), a locked preview of what logging in
 * brings, then where to find answers.
 * While the first account check runs it stays empty, so a signed-in person never sees the welcome flash past.
 */
export default function HomeScreen() {
  const focused = useIsFocused();
  const { c } = useTheme();
  const { t } = useI18n();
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
  // On the very first launch, once the logo has flown to the header, How it works floats up by itself, once ever
  // (the island marks itself seen). Anyone signed in skips it; it stays in the ☰ menu for everyone.
  const afterIntro = () => {
    setOpening(false);
    if (!signedIn && !store.get('howSeen')) router.push('/how-it-works');
  };

  return (
    <PageScroll.Provider value={scroll}>
      <View style={styles.fill}>
        <Animated.ScrollView
          ref={ref} {...backdrop} showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingTop: bars.top + (signedIn ? space[4] : 36), paddingBottom: bars.bottom + 24 }}
          refreshControl={signedIn ? (
            <RefreshControl refreshing={home.refreshing} onRefresh={home.refresh} tintColor={c.ink3} colors={[c.tide]} progressBackgroundColor={c.print} progressViewOffset={bars.top} />
          ) : undefined}
        >
          {user === undefined ? null : user && signedIn ? (
            <MyHome name={user.name} data={home.data} failed={home.failed} retry={home.refresh} />
          ) : (
            <>
              <Hero phase={phase} focused={focused} />
              <LockedHome />
              <View style={styles.help}>
                <Button kind="plain" icon="help" title={t('Help and support')} onPress={(e) => go('/support', e)} />
              </View>
            </>
          )}
        </Animated.ScrollView>
        {opening && focused && !signedIn && <Intro onLand={() => setPhase('land')} onDone={() => setPhase(null)} onGone={afterIntro} />}
      </View>
    </PageScroll.Provider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  help: { alignItems: 'center', marginTop: space[6] },
});
