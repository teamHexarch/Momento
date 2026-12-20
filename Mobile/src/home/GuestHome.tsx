import { useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Keyboard, Pressable, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { api } from '@/api';
import { useAccount } from '@/auth/AccountProvider';
import { DRAFT_KEY, readDraft } from '@/create/draft';
import { useI18n } from '@/i18n';
import { CODE_LENGTH } from '@/join/code';
import { CodeBoxes } from '@/join/CodeBoxes';
import { keepFound, lookupProblem, type LookupState } from '@/join/lookup';
import { store } from '@/store';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, margin, motion, space } from '@/theme/tokens';
import { useBarSpace } from '@/ui/bars';
import { go } from '@/ui/bubble';
import { Button } from '@/ui/Button';
import { useFeedback } from '@/ui/Feedback';
import { tick } from '@/ui/haptics';
import { Icon } from '@/ui/Icon';
import { Message } from '@/ui/Layout';
import { Text } from '@/ui/Text';

/** the room HomeScreen leaves over and under the page, inside the header and the dock */
export const HOME_PAD = { top: space[3], bottom: space[2] };
/** the least room between the question's block and the keyboard */
const CLEAR = space[5];

/** null: just there. While the opening animation plays: 'hold' hides, 'land' brings everything in */
export type Phase = 'hold' | 'land' | null;

/**
 * Home for someone who isn't logged in: a guest with a code, nearly always. So it asks for the code and nothing else.
 * Whole, the code is looked up by itself and its album opens; a wrong one is put right where it stands. Anything else
 * they may have come for is one quiet line at the foot.
 */
export function GuestHome({ phase }: { phase: Phase }) {
  const { t } = useI18n();
  const { still } = useTheme();
  const { width, height } = useWindowDimensions();
  const bars = useBarSpace();
  const [code, setCode] = useState('');
  const [state, setState] = useState<LookupState>({ at: 'typing' });
  const asked = useRef(0);

  const look = async (value: string) => {
    const mine = ++asked.current;
    setState({ at: 'checking' });
    try {
      const album = await api.albums.preview(value);
      if (mine !== asked.current) return;
      keepFound(value, album);
      Keyboard.dismiss();
      setState({ at: 'typing' });
      // under the window that has opened over them, the tiles empty for the next time
      if (go({ pathname: '/join/[code]', params: { code: value, kind: 'album' } })) setTimeout(() => setCode((now) => (now === value ? '' : now)), 700);
    } catch (e) {
      if (mine !== asked.current) return;
      setState({ at: 'problem', problem: lookupProblem(e), said: e instanceof Error ? e.message : undefined });
    }
  };
  const change = (value: string) => {
    if (value === code) return;
    setCode(value);
    if (value.length === CODE_LENGTH) { tick(); look(value); return; }
    asked.current++;
    setState({ at: 'typing' });
  };

  // the block keeps clear of the keyboard, gliding up as far as it must
  const block = useRef<ComponentRef<typeof View>>(null);
  const lift = useSharedValue(0);
  const lifted = useRef(0);
  useEffect(() => {
    const to = (by: number) => {
      lifted.current = by;
      lift.value = still ? -by : withSpring(-by, motion.spring.lensSlide);
    };
    const up = Keyboard.addListener('keyboardDidShow', (e) => {
      block.current?.measureInWindow((_x, y, _w, h) => to(Math.max(0, y + lifted.current + h + CLEAR - e.endCoordinates.screenY)));
    });
    const down = Keyboard.addListener('keyboardDidHide', () => to(0));
    return () => { up.remove(); down.remove(); };
  }, [still, lift]);
  const raised = useAnimatedStyle(() => ({ transform: [{ translateY: lift.value }] }));

  const problem = state.at === 'problem' && (
    state.problem === 'unknown' ? t('No album has that code. Check it and try again.')
      : state.problem === 'offline' ? t('Check your connection, then try again.')
        : state.said ?? t('Something went wrong'));

  return (
    <View style={[styles.page, { paddingHorizontal: margin(width), minHeight: height - bars.top - bars.bottom - HOME_PAD.top - HOME_PAD.bottom }]}>
      <View style={styles.above} />
      <Animated.View style={raised}>
        <View ref={block} collapsable={false} style={styles.block}>
          <Entrance phase={phase} delay={440}>
            <Text variant="display" accessibilityRole="header">{t('What’s the code?')}</Text>
          </Entrance>
          <Entrance phase={phase} delay={570}>
            <CodeBoxes tiles value={code} onChange={change} onDone={(v) => { if (v.length === CODE_LENGTH) look(v); }} checking={state.at === 'checking'} />
          </Entrance>
          <Entrance phase={phase} delay={700} style={styles.help}>
            <View style={styles.grow}>
              {problem ? <Message kind="error" text={problem} /> : <Text tone="ink2">{t('It’s on the host’s card or screen.')}</Text>}
            </View>
            <Button kind="glass" icon="scan" title={t('Scan it')} onPress={() => router.navigate('/scan')} />
          </Entrance>
        </View>
      </Animated.View>
      <View style={styles.below} />
      <Entrance phase={phase} delay={830}><Foot /></Entrance>
    </View>
  );
}

/** The one line at the foot: what is waiting for them (an email to confirm, an album half made), or the way to start one */
function Foot() {
  const { t } = useI18n();
  const { user, refresh } = useAccount();
  const { toast } = useFeedback();
  // what was half made on Create, looked for again each time Home comes to the front
  const [making, setMaking] = useState<string | null>(null);
  useFocusEffect(useCallback(() => { setMaking(readDraft(store.get(DRAFT_KEY), Date.now())?.name ?? null); }, []));
  if (user && user.emailVerified === false) {
    return (
      <Line ask={t('Confirm your email to view albums.')} does={t('I’ve confirmed it')} onPress={async () => {
        const u = await refresh();
        if (u?.emailVerified === false) toast(t('Not confirmed yet'), t('Open the link in the email first.'));
      }} />
    );
  }
  if (making) return <Line does={t('Finish creating $1', making)} onPress={() => go('/create')} />;
  return <Line ask={t('No code?')} does={t('Start an album')} onPress={() => router.navigate('/new')} />;
}

function Line({ ask, does, onPress }: { ask?: string; does: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={ask ? `${ask} ${does}` : does} hitSlop={8} onPress={() => { tick(); onPress(); }} style={({ pressed }) => [styles.line, pressed && styles.pressed]}>
      {!!ask && <Text tone="ink2">{ask}</Text>}
      <View style={styles.does}>
        <Text tone="link" style={styles.link}>{does}</Text>
        <Icon name="forward" size={18} color={c.link} strokeWidth={2.2} />
      </View>
    </Pressable>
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
  page: {},
  // a little above the middle
  above: { flexGrow: 3, minHeight: space[4] },
  below: { flexGrow: 4, minHeight: space[6] },
  block: { gap: space[5] },
  help: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  grow: { flex: 1 },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space[2], minHeight: 44 },
  does: { flexDirection: 'row', alignItems: 'center', gap: space[1], flexShrink: 1 },
  link: { fontFamily: fonts.bodySemibold, flexShrink: 1 },
  pressed: { opacity: 0.6 },
});
