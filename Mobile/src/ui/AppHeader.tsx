import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space } from '@/theme/tokens';
import { useAccount } from '@/auth/AccountProvider';
import { useUnread } from '@/notify/UnreadProvider';
import { useI18n } from '@/i18n';
import { Icon, LogoMark, type IconName } from './Icon';
import { IconButton } from './Button';
import { Text } from './Text';
import { useFeedback } from './Feedback';

/**
 * The header from the sketch: "Θ MOMENTO" on the left, ☰ on the right. The menu holds About us, Log out,
 * Dark/Light and Report an issue (and Notifications, which the website keeps under its bell).
 */
export function AppHeader() {
  const { c, toggle } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { user, logout } = useAccount();
  const { unread } = useUnread();
  const { toast, fail, confirm } = useFeedback();
  const [open, setOpen] = useState(false);

  const go = (fn: () => void) => { setOpen(false); setTimeout(fn, 120); };
  const items: { icon: IconName; label: string; onPress: () => void; badge?: number }[] = [
    { icon: 'bell', label: t('Notifications'), badge: unread, onPress: () => go(() => router.push(user ? '/notifications' : '/login')) },
    { icon: 'info', label: t('About us'), onPress: () => go(() => router.push('/about')) },
    { icon: c.scheme === 'dark' ? 'sun' : 'moon', label: c.scheme === 'dark' ? t('Light') : t('Dark'), onPress: () => { toggle(); setOpen(false); } },
    { icon: 'report', label: t('Report an issue'), onPress: () => go(() => router.push('/support')) },
    user
      ? { icon: 'logout', label: t('Log out'), onPress: () => go(async () => {
          if (!(await confirm({ title: t('Log out?'), ok: t('Log out') }))) return;
          try { await logout(); toast(t('You’re logged out'), t('Log back in any time')); } catch (e) { fail(e, t('Could not log out')); }
        }) }
      : { icon: 'logout', label: t('Log in'), onPress: () => go(() => router.push('/login')) },
  ];

  return (
    <View style={[styles.bar, { paddingTop: insets.top + space[2], backgroundColor: c.paper }]}>
      <Pressable accessibilityRole="header" accessibilityLabel="Momento" style={styles.brand} onPress={() => router.navigate('/')}>
        <LogoMark size={28} />
        <Text style={[styles.word, { color: c.ink }]}>MOMENTO</Text>
      </Pressable>
      <IconButton name="menu" label={t('Menu')} onPress={() => setOpen(true)} badge={unread} size={26} />

      <Modal transparent visible={open} animationType="fade" onRequestClose={() => setOpen(false)} statusBarTranslucent>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: c.backdrop }]} onPress={() => setOpen(false)} accessibilityLabel={t('Close')} />
        <View style={[styles.menu, { top: insets.top + 56, backgroundColor: c.print, borderColor: c.rule, shadowColor: c.shade }]} accessibilityViewIsModal>
          {items.map((it) => (
            <Pressable key={it.label} accessibilityRole="menuitem" onPress={it.onPress}
              style={({ pressed }) => [styles.item, { backgroundColor: pressed ? c.paper2 : 'transparent' }]}>
              <Icon name={it.icon} size={20} color={c.ink2} />
              <Text variant="bodyStrong" style={{ flex: 1 }}>{it.label}</Text>
              {!!it.badge && <View style={[styles.dot, { backgroundColor: c.cherry }]}><Text variant="caption" style={{ color: '#fff' }}>{it.badge}</Text></View>}
            </Pressable>
          ))}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space[4], paddingBottom: space[2] },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  word: { fontFamily: fonts.display, fontSize: 24, letterSpacing: 2.4 },
  menu: {
    position: 'absolute', right: space[3], minWidth: 230, borderRadius: radius.menu, paddingVertical: space[2],
    borderWidth: StyleSheet.hairlineWidth, shadowOpacity: 0.25, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 10,
  },
  item: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[4], minHeight: 48 },
  dot: { minWidth: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
});
