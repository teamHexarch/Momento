import { useEffect, useReducer } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { router } from 'expo-router';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, margin, radius, space } from '@/theme/tokens';
import { useAccount } from '@/auth/AccountProvider';
import { devMode } from '@/dev/devMode';
import { useUnread } from '@/notify/UnreadProvider';
import { useI18n } from '@/i18n';
import { AlbumGlyph } from './Icon';
import { usePageScrollY } from './Backdrop';
import { HEADER, homeTop, opening } from './bars';
import { IconButton } from './Button';
import { GlassBackground, GlassSurface } from './glass';
import { tick } from './haptics';
import { Menu, type MenuEntry } from './Menu';
import { Text } from './Text';
import { useFeedback } from './Feedback';
import { go } from '@/ui/bubble';
import { useSwitchAccount } from '@/auth/useSwitchAccount';
import { useUploads } from '@/upload/UploadProvider';

const BUTTON = HEADER.button;
const FADE = 24;

/**
 * The website's phone header (GlassNav.tsx): the brand button, the bell, and one menu for everything. Signed out, Home
 * also offers Log in and Sign up. It floats over the page; once the
 * page has scrolled, a soft veil of its colour comes in so what passes underneath fades away.
 */
export function AppHeader({ home }: { home?: boolean }) {
  const { c } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { user, logout, accounts } = useAccount();
  const switcher = useSwitchAccount();
  const { items: uploads } = useUploads();
  const { unread } = useUnread();
  const { toast, fail, confirm } = useFeedback();
  const signedOut = user === null;
  const y = usePageScrollY();
  const veil = useAnimatedStyle(() => ({ opacity: y ? Math.min(Math.max(y.value / 40, 0), 1) : 0 }));
  // opened logged out, it comes in with Home, once the opening has gone
  const arrive = useAnimatedStyle(() => ({ opacity: 1 - opening.value }));
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => devMode.subscribe(redraw), []);
  const dev = devMode.on();

  const enterDev = () => {
    devMode.enter();
    router.navigate('/');
    toast(t('Dev mode'), t('A demo account with demo albums. Nothing is sent to Momento.'));
  };
  const leaveDev = async () => {
    if (!(await confirm({ title: t('Leave dev mode?'), body: t('You go back to your own account, or to logged out.'), ok: t('Leave dev mode') }))) return;
    devMode.leave();
    router.navigate('/');
  };
  // held for three seconds, the Momento button puts Dev mode in the menu (it's always there in a development build)
  const { width } = useWindowDimensions();
  const unlockDev = () => {
    if (devMode.offered()) return;
    tick();
    devMode.unlock();
    toast(t('Dev mode'), t('It’s in the menu now.'));
  };

  const logOut = async () => {
    if (!(await confirm({ title: t('Log out?'), ok: t('Log out') }))) return;
    try {
      // photos still uploading: no other account takes over, so the rest of the queue can't go out as them
      const next = await logout({ takeOver: !uploads.some((i) => i.state === 'waiting' || i.state === 'sending') });
      toast(t('You’re logged out'), next ? t('Now using %1', next.name) : t('Log back in any time'));
    } catch (e) { fail(e, t('Could not log out')); }
  };
  // Only what has no home of its own: the tabs already go to Home, Albums, Social and Settings, and Settings holds
  // Reviews, About, Terms and the light or dark choice
  const items: MenuEntry[] = [
    signedOut && { icon: 'enter', label: t('Log in'), onPress: () => router.push('/login') },
    signedOut && { icon: 'userPlus', label: t('Sign up'), onPress: () => router.push('/signup') },
    signedOut && 'separator',
    { icon: 'info', label: t('How it works'), onPress: () => router.push('/how-it-works') },
    signedOut && { icon: 'image', label: t('Sample album'), onPress: () => go('/sample') },
    { icon: 'help', label: t('Help and support'), onPress: () => go('/support') },
    !dev && devMode.offered() && 'separator',
    !dev && devMode.offered() && { icon: 'zap', label: t('Dev mode'), onPress: enterDev },
    !!user && 'separator',
    // Switch account (Audit #2, FE#19): signed in, or signed out with accounts still kept here
    !dev && (!!user || accounts.length > 0) && { icon: 'users', label: t('Switch account'), onPress: switcher.pick },
    !!user && dev && { icon: 'zap', label: t('Leave dev mode'), danger: true, onPress: leaveDev },
    !!user && !dev && { icon: 'logout', label: t('Log out'), danger: true, onPress: logOut },
  ];

  return (
    <Animated.View pointerEvents="box-none" style={[styles.bar, { paddingTop: insets.top + space[2], paddingHorizontal: margin(width) }, arrive]}>
      <Animated.View pointerEvents="none" style={[styles.fade, { backgroundImage: `linear-gradient(to bottom, ${c.ground}F2 0%, ${c.ground}EB 52%, ${c.ground}9E 72%, ${c.ground}40 88%, ${c.ground}00 100%)` }, veil]} />
      <GlassBackground color={c.lg.bar}>
        {dev && (
          // always in sight while the app shows demo data; tap to leave
          <View pointerEvents="box-none" style={[styles.devRow, { top: insets.top + space[2] }]}>
            <GlassSurface accessibilityLabel={t('Leave dev mode')} onPress={leaveDev} style={styles.dev}>
              <View style={[styles.devDot, { backgroundColor: c.lg.control }]} />
              <Text numberOfLines={1} style={styles.word}>{t('Dev mode')}</Text>
            </GlassSurface>
          </View>
        )}
        <GlassSurface accessibilityLabel={t('Momento, home')} onPress={() => { tick(); if (home) homeTop.current?.(); else router.navigate('/'); }} onLongPress={unlockDev} delayLongPress={3000} style={styles.round}>
          <AlbumGlyph size={24} />
        </GlassSurface>
        {home && signedOut && (
          // Two separate, equal buttons (Audit #1, Issue 1): one pill holding both, with only Sign up raised in its own
          // glass, read as an on/off switch with Log in switched off
          <View style={styles.auth}>
            <GlassSurface accessibilityRole="button" onPress={() => { tick(); router.push('/login'); }} style={styles.enter}>
              <Text numberOfLines={1} style={styles.word}>{t('Log in')}</Text>
            </GlassSurface>
            <GlassSurface accessibilityRole="button" onPress={() => { tick(); router.push('/signup'); }} style={styles.enter}>
              <Text numberOfLines={1} style={styles.word}>{t('Sign up')}</Text>
            </GlassSurface>
          </View>
        )}
        <View style={styles.space} />
        {!!user && <IconButton name="bell" label={t('Notifications')} badge={unread} diameter={BUTTON} onPress={(e) => go('/notifications', e)} />}
        <Menu label={t('Menu')} items={items} trigger={(open) => <IconButton name="menu" label={t('Menu')} diameter={BUTTON} onPress={open} />} />
      </GlassBackground>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', left: 0, right: 0, top: 0, flexDirection: 'row', alignItems: 'center', gap: space[2], paddingBottom: space[2] },
  fade: { position: 'absolute', left: 0, right: 0, top: 0, bottom: -FADE },
  round: { width: BUTTON, height: BUTTON, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  auth: { flexDirection: 'row', flexShrink: 1, gap: space[2] },
  enter: { flexShrink: 1, height: BUTTON, justifyContent: 'center', paddingHorizontal: 16, borderRadius: radius.pill },
  word: { fontFamily: fonts.bodySemibold, fontSize: 14, lineHeight: 18 },
  space: { flex: 1 },
  devRow: { position: 'absolute', start: 0, end: 0, alignItems: 'center' },
  dev: { flexDirection: 'row', alignItems: 'center', gap: space[2], height: BUTTON, paddingHorizontal: space[4], borderRadius: radius.pill },
  devDot: { width: 8, height: 8, borderRadius: 4 },
});
