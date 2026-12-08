import { useEffect, useState, type ComponentType } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, margin, shore, space } from '@/theme/tokens';
import { useI18n } from '@/i18n';
import { Card } from '@/ui/Layout';
import { Text } from '@/ui/Text';
import { GrowLine, RiseIn, useOnScreen } from './scroll';
import { AlbumArt, CodeArt, MapArt, RadarArt, UploadArt } from './StepArt';

const STEP_TIME = 6500;

/** Five illustrated steps. Autoplay lights them one after another with a timer bar; tapping one takes over */
export function HowItWorks({ focused }: { focused: boolean }) {
  const { still } = useTheme();
  const { t } = useI18n();
  const { width, height } = useWindowDimensions();
  const { ref, seen, onLayout } = useOnScreen(0.2);
  const [step, setStep] = useState(0);
  const [tapped, setTapped] = useState(false);
  const auto = !still && !tapped;
  const time = useSharedValue(0);

  const steps: { Art: ComponentType<{ live: boolean }>; title: string; text: string }[] = [
    { Art: MapArt, title: t('Create the event'), text: t('Name it, pick the date, and choose where the photos are saved. Add a venue check if only the people there should join.') },
    { Art: CodeArt, title: t('Put the code out'), text: t('Momento makes a QR code and a seven-character code. Print it, show it on a screen, or send the link.') },
    { Art: RadarArt, title: t('Guests scan and join'), text: t('One scan, a quick sign-up, and they’re in.') },
    { Art: UploadArt, title: t('Everyone shares'), text: t('Guests share straight from their Photos app, from phones and cameras alike.') },
    { Art: AlbumArt, title: t('It all lands in one album'), text: t('Full quality, grouped by camera and phone, kept in Momento’s private cloud. Yours to download, print or relive.') },
  ];

  const go = (i: number) => { time.value = 0; setStep(i); };
  const next = () => go((step + 1) % steps.length);
  // the timer bar runs while the steps are on screen, and picks up where it stopped
  useEffect(() => {
    if (!auto || !seen || !focused) return;
    scheduleOnUI(() => {
      'worklet';
      time.value = withTiming(1, { duration: STEP_TIME * (1 - time.value), easing: Easing.linear }, (done) => {
        'worklet';
        if (done) scheduleOnRN(next);
      });
    });
    return () => cancelAnimation(time);
  }, [step, auto, seen, focused]);

  return (
    <View style={{ paddingTop: height * 0.09, paddingHorizontal: margin(width), paddingBottom: space[8] }}>
      <RiseIn>
        <Text variant="title" accessibilityRole="header">{t('How it works')}</Text>
        <Text tone="ink2" style={styles.lede}>{t('From the first photo to the album you keep, in five steps.')}</Text>
      </RiseIn>
      <GrowLine style={styles.grow} />
      <Animated.View ref={ref} onLayout={onLayout} collapsable={false}>
        {steps.map((s, i) => (
          <Step
            key={i} {...s} index={i} state={i === step ? 'on' : i < step ? 'done' : 'idle'} timer={auto ? time : null}
            last={i === steps.length - 1} focused={focused} onPress={() => { setTapped(true); go(i); }}
          />
        ))}
      </Animated.View>
    </View>
  );
}

function Step({ Art, title, text, index, state, timer, last, focused, onPress }: {
  Art: ComponentType<{ live: boolean }>; title: string; text: string; index: number; state: 'on' | 'done' | 'idle';
  timer: SharedValue<number> | null; last: boolean; focused: boolean; onPress: () => void;
}) {
  const { c, still } = useTheme();
  const night = c.scheme === 'dark';
  const on = state === 'on';
  const { ref, seen, onLayout } = useOnScreen();
  const accent = night ? shore.ink : '#94450A';
  const gradient = (to: string) => `linear-gradient(${to}, ${shore.paper2}, ${accent})`;
  const lit = useSharedValue(on ? 1 : 0);
  const done = useSharedValue(state === 'done' ? 1 : 0);
  useEffect(() => {
    lit.value = withTiming(on ? 1 : 0, { duration: still ? 0 : 450 });
    done.value = withTiming(state === 'done' ? 1 : 0, { duration: still ? 0 : 700, easing: Easing.bezier(0.2, 0.8, 0.2, 1) });
  }, [state, still]);
  const ring = useAnimatedStyle(() => ({ opacity: lit.value }));
  const art = useAnimatedStyle(() => ({ transform: [{ scale: 1 + 0.02 * lit.value }] }));
  const trail = useAnimatedStyle(() => ({ transform: [{ scaleY: done.value }] }));

  return (
    <RiseIn delay={index * 70}>
      <Animated.View ref={ref} onLayout={onLayout} collapsable={false}>
        <Card onPress={onPress} style={styles.card}>
          <Animated.View
            pointerEvents="none"
            style={[styles.ring, { boxShadow: night
              ? '0px 0px 0px 1.5px rgba(232,242,240,0.5), 0px 2px 6px rgba(47,127,119,0.2), 0px 34px 54px -26px rgba(47,127,119,0.6)'
              : '0px 0px 0px 1.5px rgba(154,96,61,0.42), 0px 2px 6px rgba(154,96,61,0.12), 0px 34px 54px -26px rgba(154,96,61,0.5)' }, ring]}
          />
          <Animated.View style={[styles.art, art]}><Art live={seen && focused} /></Animated.View>
          <View style={styles.top}>
            <View style={[styles.halo, on && { backgroundColor: night ? 'rgba(232,242,240,0.2)' : 'rgba(154,96,61,0.18)' }]}>
              <View style={[styles.no, on ? { backgroundColor: c.ink } : state === 'done' ? { backgroundColor: c.paper2 }
                : { backgroundColor: c.paper, boxShadow: `inset 0px 0px 0px 1.5px ${night ? 'rgba(238,243,242,0.14)' : 'rgba(20,51,46,0.14)'}` }]}>
                <Text style={[styles.noText, { color: on ? c.paper : state === 'done' ? c.ink : c.ink3 }]}>{`0${index + 1}`}</Text>
              </View>
            </View>
            <Text style={styles.title}>{title}</Text>
          </View>
          <Text tone="ink2" style={styles.text}>{text}</Text>
          <TimerBar time={on ? timer : null} gradient={gradient('to right')} />
        </Card>
      </Animated.View>
      {!last && (
        <View style={[styles.link, { backgroundColor: night ? 'rgba(255,255,255,0.1)' : 'rgba(20,51,46,0.1)' }]}>
          <Animated.View style={[styles.trail, { backgroundImage: gradient('to bottom') }, trail]} />
        </View>
      )}
    </RiseIn>
  );
}

/** The current card's timer; keeps its space on the others, so no card changes height */
function TimerBar({ time, gradient }: { time: SharedValue<number> | null; gradient: string }) {
  const { c } = useTheme();
  const run = useAnimatedStyle(() => ({ transform: [{ scaleX: time ? time.value : 0 }] }), [time]);
  return (
    <View style={[styles.timer, { backgroundColor: c.scheme === 'dark' ? 'rgba(255,255,255,0.1)' : 'rgba(20,51,46,0.08)', opacity: time ? 1 : 0 }]}>
      <Animated.View style={[styles.run, { backgroundImage: gradient }, run]} />
    </View>
  );
}

const styles = StyleSheet.create({
  lede: { marginTop: 18, fontSize: 17, lineHeight: 28 },
  grow: { marginTop: 22, marginBottom: 29 },
  card: { padding: space[4], paddingBottom: space[5] },
  ring: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 28 },
  art: { marginBottom: space[4] },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, marginLeft: -1 },
  halo: { padding: 5, borderRadius: 22 },
  no: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  noText: { fontFamily: fonts.bodySemibold, fontSize: 12.5, lineHeight: 16, fontVariant: ['tabular-nums'] },
  title: { flex: 1, marginTop: 11, fontFamily: fonts.bodySemibold, fontSize: 18, lineHeight: 23, letterSpacing: -0.36 },
  text: { marginTop: 5, marginBottom: 18, marginHorizontal: 4, fontSize: 15, lineHeight: 24 },
  timer: { height: 3, marginHorizontal: 4, borderRadius: 2, overflow: 'hidden' },
  run: { height: 3, transformOrigin: 'left' },
  link: { width: 2, height: 15, marginLeft: 36, borderRadius: 2 },
  trail: { flex: 1, transformOrigin: 'top' },
});
