import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useAccount } from '@/auth/AccountProvider';
import { DRAFT_KEY, readDraft } from '@/create/draft';
import { useI18n } from '@/i18n';
import { store } from '@/store';
import { useTheme } from '@/theme/ThemeProvider';
import { margin, motion, space } from '@/theme/tokens';
import { useBarSpace } from '@/ui/bars';
import { go, type From } from '@/ui/bubble';
import { Button } from '@/ui/Button';
import { useFeedback } from '@/ui/Feedback';
import { Icon, type IconName } from '@/ui/Icon';
import { Card } from '@/ui/Layout';
import { Text } from '@/ui/Text';
import { JoinPopup } from './JoinPopup';
import { SampleCard } from './SampleCard';

/** a phone shorter than this (points) */
const SHORT = 720;
/** the room HomeScreen leaves over and under the page, inside the header and the dock */
export const HOME_PAD = { top: space[3], bottom: space[2] };

/** null: just there. While the opening animation plays: 'hold' hides, 'land' brings everything in */
export type Phase = 'hold' | 'land' | null;

/**
 * Home for someone who isn't logged in, all on one screen: what Momento is, one picture of it (the sample album), and
 * the two things to do: join with a host's code, or make an album. What is waiting for them (something half made, an
 * email to confirm) shows above those, only when there is something.
 */
export function GuestHome({ phase }: { phase: Phase }) {
  const { t } = useI18n();
  const { user, refresh } = useAccount();
  const { toast } = useFeedback();
  const { width, height } = useWindowDimensions();
  const bars = useBarSpace();
  const [joining, setJoining] = useState(false);
  // what was half made on Create, looked for again each time Home comes to the front
  const [making, setMaking] = useState<string | null>(null);
  useFocusEffect(useCallback(() => { setMaking(readDraft(store.get(DRAFT_KEY), Date.now())?.name ?? null); }, []));

  return (
    // as tall as the screen between the header and the dock, so the picture takes what is left over
    <View style={[styles.page, { paddingHorizontal: margin(width), minHeight: height - bars.top - bars.bottom - HOME_PAD.top - HOME_PAD.bottom }]}>
      <Entrance phase={phase} delay={440} style={styles.head}>
        <Text variant="display" accessibilityRole="header">{t('Moments,{0}kept.').replace('{0}', ' ')}</Text>
        <Text tone="ink2">{t('Every photo from your event,{0}in one shared album.').replace('{0}', '\n')}</Text>
      </Entrance>

      <Entrance phase={phase} delay={570} style={styles.picture}><SampleCard /></Entrance>

      {!!user && user.emailVerified === false && (
        <Way icon="mail" title={t('Confirm your email to view albums.')} detail={t('I’ve confirmed it')} onPress={async () => {
          const u = await refresh();
          if (u?.emailVerified === false) toast(t('Not confirmed yet'), t('Open the link in the email first.'));
        }} />
      )}
      {!!making && <Way icon="plus" title={t('Finish creating $1', making)} detail={t('What you’ve filled in is kept.')} onPress={(e) => go('/create', e)} />}

      <Entrance phase={phase} delay={700} style={styles.ways}>
        {/* side by side on a short phone, which leaves the picture its room */}
        <View style={[styles.two, height < SHORT && styles.beside]}>
          <Button big title={t('Join with a code')} onPress={() => setJoining(true)} style={height < SHORT && styles.half} />
          <Button big kind="glass" title={t('Create an album')} onPress={() => router.navigate('/new')} style={height < SHORT && styles.half} />
        </View>
        <Button kind="plain" title={t('How it works')} onPress={() => router.push('/how-it-works')} />
      </Entrance>

      {joining && <JoinPopup onClose={() => setJoining(false)} />}
    </View>
  );
}

/** A card that leads somewhere: an icon, what it is, and an arrow */
function Way({ icon, title, detail, onPress }: { icon: IconName; title: string; detail: string; onPress: (e: From) => void }) {
  const { c } = useTheme();
  return (
    <Card onPress={onPress} accessibilityLabel={`${title}. ${detail}`} style={styles.way}>
      <View style={[styles.chip, { backgroundColor: c.paper2 }]}><Icon name={icon} size={20} strokeWidth={2} /></View>
      <View style={styles.grow}>
        <Text variant="heading">{title}</Text>
        <Text variant="small" tone="ink2">{detail}</Text>
      </View>
      <Icon name="forward" size={20} color={c.ink2} />
    </Card>
  );
}

function Entrance({ phase, delay, style, children }: { phase: Phase; delay: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const p = useSharedValue(phase ? 0 : 1);
  useEffect(() => {
    if (phase === 'land') p.value = withDelay(delay, withTiming(1, { duration: 900, easing: Easing.bezier(...motion.ease.out) }));
    else if (!phase) p.value = 1;
  }, [phase, delay, p]);
  const enter = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ translateY: 34 * (1 - p.value) }] }));
  return <Animated.View style={[style, enter]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  page: { gap: space[4] },
  head: { gap: space[1] },
  picture: { flexGrow: 1 },
  ways: { gap: space[2] },
  two: { gap: space[2] },
  beside: { flexDirection: 'row' },
  half: { flex: 1, paddingHorizontal: space[3] },
  grow: { flex: 1 },
  way: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[3] },
  chip: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});
