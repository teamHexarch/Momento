import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTheme, type ThemeChoice } from '@/theme/ThemeProvider';
import { fonts, radius, space } from '@/theme/tokens';
import { useAccount } from '@/auth/AccountProvider';
import { useUnread } from '@/notify/UnreadProvider';
import { useI18n } from '@/i18n';
import { AlbumGlyph } from './Icon';
import { IconButton } from './Button';
import { GlassBackground, GlassSurface } from './glass';
import { tick } from './haptics';
import { Menu, type MenuEntry } from './Menu';
import { Text } from './Text';
import { useFeedback } from './Feedback';

const BUTTON = 48;
const FADE = 20;

/**
 * The website's phone header (GlassNav.tsx): the brand button, the bell, and one menu for everything. Signed out, Home
 * also offers Log in and Sign up. A soft veil of the page's colour lets what scrolls up to it fade away.
 */
export function AppHeader({ home }: { home?: boolean }) {
  const { c, choice, setChoice } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { user, logout } = useAccount();
  const { unread } = useUnread();
  const { toast, fail, confirm } = useFeedback();
  const signedOut = user === null;

  const logOut = async () => {
    if (!(await confirm({ title: t('Log out?'), ok: t('Log out') }))) return;
    try { await logout(); toast(t('You’re logged out'), t('Log back in any time')); } catch (e) { fail(e, t('Could not log out')); }
  };
  const look = (value: ThemeChoice, label: string): MenuEntry => ({ label, selected: choice === value, keepOpen: true, onPress: () => setChoice(value) });
  const items: MenuEntry[] = [
    { icon: 'home', label: t('Home'), onPress: () => router.navigate('/') },
    { icon: 'stack', label: t('My albums'), onPress: () => router.navigate('/albums') },
    { icon: 'social', label: t('Social'), onPress: () => router.navigate('/events') },
    { icon: 'sliders', label: t('Settings'), onPress: () => router.navigate('/settings') },
    { icon: 'social', label: t('Reviews'), onPress: () => router.push('/reviews') },
    signedOut && 'separator',
    signedOut && { icon: 'enter', label: t('Log in'), onPress: () => router.push('/login') },
    signedOut && { icon: 'userPlus', label: t('Sign up'), onPress: () => router.push('/signup') },
    'separator',
    { heading: t('Appearance') },
    look('light', t('Light')),
    look('dark', t('Dark')),
    look('system', t('System')),
    'separator',
    { icon: 'help', label: t('Help and support'), onPress: () => router.push('/support') },
    { icon: 'info', label: t('About'), onPress: () => router.push('/about') },
    !!user && { icon: 'logout', label: t('Log out'), danger: true, onPress: logOut },
  ];

  return (
    <View style={[styles.bar, { paddingTop: insets.top + space[2] }]}>
      <View pointerEvents="none" style={[styles.fade, { backgroundImage: `linear-gradient(to bottom, ${c.ground}E6 0%, ${c.ground}D9 80%, ${c.ground}00 100%)` }]} />
      <GlassBackground color={c.lg.bar}>
        <GlassSurface accessibilityLabel={t('Momento, home')} onPress={() => { tick(); router.navigate('/'); }} style={styles.round}>
          <AlbumGlyph size={24} />
        </GlassSurface>
        {home && signedOut && (
          <GlassSurface style={styles.auth}>
            <Pressable accessibilityRole="button" onPress={() => { tick(); router.push('/login'); }} style={({ pressed }) => [styles.enter, pressed && styles.pressed]}>
              <Text numberOfLines={1} style={styles.word}>{t('Log in')}</Text>
            </Pressable>
            <GlassSurface onPress={() => { tick(); router.push('/signup'); }} style={styles.enter}>
              <Text numberOfLines={1} style={styles.word}>{t('Sign up')}</Text>
            </GlassSurface>
          </GlassSurface>
        )}
        <View style={styles.space} />
        {!!user && <IconButton name="bell" label={t('Notifications')} badge={unread} diameter={BUTTON} onPress={() => router.push('/notifications')} />}
        <Menu label={t('Menu')} items={items} trigger={(open) => <IconButton name="menu" label={t('Menu')} diameter={BUTTON} onPress={open} />} />
      </GlassBackground>
    </View>
  );
}

const styles = StyleSheet.create({
  // above the screens, so the veil can reach down over them
  bar: { zIndex: 1, flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[3], paddingBottom: space[2] },
  fade: { position: 'absolute', left: 0, right: 0, top: 0, bottom: -FADE },
  round: { width: BUTTON, height: BUTTON, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  auth: { flexDirection: 'row', flexShrink: 1, height: BUTTON, padding: space[1], borderRadius: radius.pill },
  enter: { flexShrink: 1, justifyContent: 'center', paddingHorizontal: 14, borderRadius: radius.pill },
  word: { fontFamily: fonts.bodySemibold, fontSize: 14, lineHeight: 18 },
  pressed: { opacity: 0.6 },
  space: { flex: 1 },
});
