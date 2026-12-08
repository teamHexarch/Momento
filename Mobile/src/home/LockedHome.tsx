import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { useAccount } from '@/auth/AccountProvider';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { margin, radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { useFeedback } from '@/ui/Feedback';
import { Icon } from '@/ui/Icon';
import { Card } from '@/ui/Layout';
import { Text } from '@/ui/Text';
import { Part } from './MyHome';
import { Hairline } from './scroll';

/**
 * Home's "Quick access" when nobody is signed in: the signed-in Home's albums and to-dos as blank stand-ins, darkened,
 * under a card that says what logging in brings. With an account whose email isn't confirmed yet, the card asks for that.
 */
export function LockedHome() {
  const { c } = useTheme();
  const { t } = useI18n();
  const { width } = useWindowDimensions();
  const { user, refresh } = useAccount();
  const { toast } = useFeedback();
  const unconfirmed = !!user && user.emailVerified === false;

  return (
    <View style={{ paddingHorizontal: margin(width), marginTop: space[6] }}>
      <Part title={t('Quick access')}>
        <View style={styles.stage}>
          <View style={styles.ghosts} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden pointerEvents="none">
            <GhostAlbum />
            <Card style={styles.list}>
              <GhostRow />
              <Hairline />
              <GhostRow />
            </Card>
            <GhostAlbum />
          </View>
          <View style={[StyleSheet.absoluteFill, styles.veil, { backgroundColor: `${c.ground}C4` }]}>
            <Card style={styles.card}>
              <View style={[styles.lock, { backgroundColor: c.paper2 }]}><Icon name="lock" size={22} strokeWidth={2} /></View>
              {unconfirmed ? (
                <>
                  <Text variant="title2" accessibilityRole="header" style={styles.center}>{t('Confirm your email to view albums.')}</Text>
                  <Button big title={t('I’ve confirmed it')} style={styles.wide} onPress={async () => {
                    const u = await refresh();
                    if (u?.emailVerified === false) toast(t('Not confirmed yet'), t('Open the link in the email first.'));
                  }} />
                </>
              ) : (
                <>
                  <Text variant="title2" accessibilityRole="header" style={styles.center}>{t('Log in to see your recent albums and action items')}</Text>
                  <View style={styles.buttons}>
                    <Button big title={t('Log in')} onPress={() => router.push('/login')} style={styles.button} />
                    <Button big kind="glass" title={t('Sign up')} onPress={() => router.push('/signup')} style={styles.button} />
                  </View>
                </>
              )}
            </Card>
          </View>
        </View>
      </Part>
    </View>
  );
}

/** A blank album card: a cover and three lines */
function GhostAlbum() {
  const { c } = useTheme();
  const fill = { backgroundColor: c.paper2 };
  return (
    <Card style={styles.album}>
      <View style={[styles.cover, fill]} />
      <View style={styles.lines}>
        <View style={[styles.bar, fill, { width: '40%' }]} />
        <View style={[styles.bar, styles.thick, fill, { width: '80%' }]} />
        <View style={[styles.bar, fill, { width: '60%' }]} />
      </View>
    </Card>
  );
}

/** A blank to-do: a small picture, two lines and a button */
function GhostRow() {
  const { c } = useTheme();
  const fill = { backgroundColor: c.paper2 };
  return (
    <View style={styles.row}>
      <View style={[styles.tile, fill]} />
      <View style={styles.lines}>
        <View style={[styles.bar, styles.thick, fill, { width: '75%' }]} />
        <View style={[styles.bar, fill, { width: '55%' }]} />
        <View style={[styles.pill, fill]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { minHeight: 380 },
  ghosts: { gap: space[3] },
  veil: { justifyContent: 'center', paddingHorizontal: space[3], borderRadius: radius.card },
  card: { alignItems: 'center', gap: space[3], paddingVertical: space[6] },
  lock: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3], alignSelf: 'stretch', marginTop: space[1] },
  button: { flexGrow: 1, paddingHorizontal: space[3] },
  wide: { alignSelf: 'stretch', marginTop: space[1] },
  album: { padding: 0, flexDirection: 'row', overflow: 'hidden' },
  cover: { width: 108, height: 116 },
  lines: { flex: 1, gap: 10, padding: space[4], justifyContent: 'center' },
  bar: { height: 10, borderRadius: 5 },
  thick: { height: 16, borderRadius: 8 },
  list: { paddingHorizontal: 0, paddingVertical: space[1] },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space[4] },
  tile: { width: 48, height: 48, borderRadius: radius.menu },
  pill: { width: 110, height: 30, borderRadius: 15, marginTop: 4 },
});
