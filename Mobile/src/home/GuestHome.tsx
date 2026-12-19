import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Image, ScrollView, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useAccount } from '@/auth/AccountProvider';
import { DRAFT_KEY, readDraft } from '@/create/draft';
import { useI18n } from '@/i18n';
import { CODE_LENGTH, normaliseCode } from '@/join/code';
import { CodeBoxes } from '@/join/CodeBoxes';
import { store } from '@/store';
import { useTheme } from '@/theme/ThemeProvider';
import { margin, motion, radius, space } from '@/theme/tokens';
import { go, type From } from '@/ui/bubble';
import { Button } from '@/ui/Button';
import { useFeedback } from '@/ui/Feedback';
import { Icon, type IconName } from '@/ui/Icon';
import { Card, Pill } from '@/ui/Layout';
import { Text } from '@/ui/Text';
import { CAMERAS, SAMPLE } from './sample';
import { samplePhotos } from './samplePhotos';

/** null: just there. While the opening animation plays: 'hold' hides, 'land' brings everything in */
export type Phase = 'hold' | 'land' | null;

/**
 * Home for someone who isn't logged in: what they can do right now. A code from a host comes first (the album can be
 * looked at before logging in), then a sample album to see what Momento makes, then hosting. With an account whose
 * email isn't confirmed yet, a card at the top asks for that.
 */
export function GuestHome({ phase }: { phase: Phase }) {
  const { t } = useI18n();
  const { user, refresh } = useAccount();
  const { toast } = useFeedback();
  const { width } = useWindowDimensions();
  const [code, setCode] = useState('');
  // what was half made on Create, looked for again each time Home comes to the front
  const [making, setMaking] = useState<string | null>(null);
  useFocusEffect(useCallback(() => { setMaking(readDraft(store.get(DRAFT_KEY), Date.now())?.name ?? null); }, []));

  const join = (value = code, from?: From) => {
    const v = normaliseCode(value);
    if (v.length !== CODE_LENGTH) { toast(t('Codes are 7 letters and numbers, like K7Q-48DM.')); return; }
    if (go({ pathname: '/join/[code]', params: { code: v, kind: 'album' } }, from)) setCode('');
  };

  return (
    <View style={[styles.page, { paddingHorizontal: margin(width) }]}>
      <Entrance phase={phase} delay={440} style={styles.head}>
        <Text variant="display" accessibilityRole="header">{t('Moments,{0}kept.').replace('{0}', ' ')}</Text>
        <Text tone="ink2">{t('Every photo from your event,{0}in one shared album.').replace('{0}', ' ')}</Text>
      </Entrance>

      {!!user && user.emailVerified === false && (
        <Card style={styles.card}>
          <Text variant="title2" accessibilityRole="header">{t('Confirm your email to view albums.')}</Text>
          <Button title={t('I’ve confirmed it')} onPress={async () => {
            const u = await refresh();
            if (u?.emailVerified === false) toast(t('Not confirmed yet'), t('Open the link in the email first.'));
          }} />
        </Card>
      )}

      {!!making && <Way icon="plus" title={t('Finish creating $1', making)} detail={t('What you’ve filled in is kept.')} onPress={(e) => go('/create', e)} />}

      <Entrance phase={phase} delay={570}>
        <Card style={styles.card}>
          <Text variant="title2" accessibilityRole="header">{t('Got a code from your host?')}</Text>
          <CodeBoxes value={code} onChange={setCode} onDone={join} />
          <View style={styles.buttons}>
            <Button title={t('Join')} onPress={(e) => join(code, e)} style={styles.button} />
            <Button kind="glass" icon="scan" title={t('Scan QR code')} onPress={() => router.navigate('/scan')} style={styles.button} />
          </View>
          <Text variant="small" tone="ink2" style={styles.center}>{t('Look first. You only log in to join.')}</Text>
        </Card>
      </Entrance>

      <Entrance phase={phase} delay={700} style={styles.part}>
        <Text variant="label" tone="ink3" accessibilityRole="header">{t('See what you get')}</Text>
        <Card style={styles.card}>
          <View style={styles.sampleHead}>
            <Text variant="title2" style={styles.grow}>{t('Rooftop Birthday')}</Text>
            <Pill text={t('Sample')} />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
            {SAMPLE.map((p) => <Image key={p.id} source={samplePhotos[p.id]} style={styles.thumb} />)}
          </ScrollView>
          <Text variant="small" tone="ink2">{t('%1 photos from %2 cameras', SAMPLE.length, CAMERAS.length)}</Text>
          <Button kind="glass" title={t('Open the sample album')} onPress={(e) => go('/sample', e)} />
        </Card>
      </Entrance>

      <Way icon="events" title={t('Hosting something?')} detail={t('Make an album and share one code.')} onPress={() => router.navigate('/new')} />

      <View style={styles.links}>
        <Button kind="plain" icon="info" title={t('How it works')} onPress={() => router.push('/how-it-works')} />
        <Button kind="plain" icon="help" title={t('Help and support')} onPress={(e) => go('/support', e)} />
      </View>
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
  page: { gap: space[5] },
  head: { gap: space[2] },
  card: { gap: space[3] },
  part: { gap: space[3] },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3] },
  button: { flexGrow: 1 },
  center: { textAlign: 'center' },
  sampleHead: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  grow: { flex: 1 },
  strip: { gap: space[2] },
  thumb: { width: 84, height: 84, borderRadius: radius.chip },
  way: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  chip: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space[3] },
});
