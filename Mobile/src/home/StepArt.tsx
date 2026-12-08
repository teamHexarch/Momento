import type { ReactNode } from 'react';
import { Image, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { cubicBezier } from 'react-native-reanimated';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, shore } from '@/theme/tokens';
import { useI18n } from '@/i18n';
import { QrCode } from '@/ui/QrCode';
import { photos } from './photos';
import { Pin } from './Pin';

/**
 * The five little drawings of How it works (home.css .art-*). They stay daylight at night, where the copper accent
 * turns deep green. `live` runs their loops (on screen); with reduce motion they stand still.
 */
export const ART_HEIGHT = 164;
type ArtProps = { live: boolean };

function useArt(live: boolean) {
  const { c, still } = useTheme();
  const night = c.scheme === 'dark';
  return {
    still,
    accent: night ? shore.ink : '#94450A',
    tint: (a: number) => `rgba(${night ? '47,127,119' : '154,96,61'},${a})`,
    /** a looping animation, or nothing */
    loop: (animationName: object, ms: number, more?: object) => (still ? null : {
      animationName, animationDuration: ms, animationIterationCount: 'infinite' as const,
      animationPlayState: live ? 'running' as const : 'paused' as const, ...more,
    } as object),
  };
}

function Art({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return (
    <View
      importantForAccessibility="no-hide-descendants" accessibilityElementsHidden pointerEvents="none"
      style={[styles.art, { boxShadow: c.scheme === 'dark' ? 'inset 0px 0px 0px 1px rgba(255,255,255,0.5), 0px 14px 30px -18px rgba(0,0,0,0.7)' : 'inset 0px 0px 0px 1px rgba(20,51,46,0.07), 0px 12px 26px -20px rgba(20,51,46,0.5)' }, style]}
    >
      {children}
    </View>
  );
}

/** The drawings' tiny words: a fixed size, as they are part of a picture */
function T({ children, size, color = shore.ink, bold = true, style }: { children: ReactNode; size: number; color?: string; bold?: boolean; style?: StyleProp<TextStyle> }) {
  return <Text allowFontScaling={false} numberOfLines={1} style={[{ fontFamily: bold ? fonts.bodySemibold : fonts.body, fontSize: size, lineHeight: size * 1.3, color }, style]}>{children}</Text>;
}

function Chip({ text, style }: { text: string; style: StyleProp<ViewStyle> }) {
  return <View style={[styles.chip, style]}><T size={11.5}>{text}</T></View>;
}

const ZONE = {
  '0%': { transform: [{ scale: 0.5 }] }, '45%': { transform: [{ scale: 1 }] },
  '80%': { transform: [{ scale: 1 }] }, '100%': { transform: [{ scale: 0.5 }] },
};

export function MapArt({ live }: ArtProps) {
  const { t } = useI18n();
  const { accent, tint, loop } = useArt(live);
  return (
    <Art style={{ backgroundColor: shore.paper }}>
      <Svg width="100%" height="100%" viewBox="0 0 320 172" preserveAspectRatio="xMidYMid slice">
        <Rect x={214} y={-12} width={130} height={72} rx={26} fill={shore.paper2} opacity={0.6} />
        <Rect x={-20} y={112} width={96} height={80} rx={24} fill={shore.paper2} opacity={0.55} />
        <Path d="M-10 146 Q 100 112 182 144 T 340 126" stroke="#6F9896" strokeOpacity={0.4} strokeWidth={16} fill="none" />
        <Path d="M0 48H320M112 0V172M244 0L204 172M0 96L320 84" stroke="#fff" strokeWidth={7} fill="none" strokeLinecap="round" />
      </Svg>
      <View style={[styles.middle, { marginTop: -59 }]}>
        <Animated.View style={[styles.round, {
          width: 118, height: 118, boxShadow: `inset 0px 0px 0px 2px ${accent}`,
          backgroundImage: `radial-gradient(circle, ${tint(0.26)} 0%, ${tint(0.1)} 70%)`,
        }, loop(ZONE, 3600, { animationTimingFunction: cubicBezier(0.45, 0, 0.2, 1) })]}>
          <View style={[styles.handle, { boxShadow: `0px 0px 0px 2px ${accent}, 0px 3px 8px rgba(20,51,46,0.3)` }]} />
        </Animated.View>
      </View>
      <View style={styles.pin}><Pin size={26} /></View>
      <Chip text={t('Rooftop Birthday')} style={{ left: 10, top: 10 }} />
      <Chip text={t('%1 m zone', 150)} style={{ right: 10, bottom: 10 }} />
    </Art>
  );
}

const SCAN = { from: { transform: [{ translateY: 0 }] }, to: { transform: [{ translateY: 94 }] } };
const POP = {
  '0%': { transform: [{ translateY: 0 }] }, '9%': { transform: [{ translateY: -5 }] },
  '22%': { transform: [{ translateY: 0 }] }, '100%': { transform: [{ translateY: 0 }] },
};

export function CodeArt({ live }: ArtProps) {
  const { t } = useI18n();
  const { loop } = useArt(live);
  return (
    <Art style={styles.codeArt}>
      <View style={styles.qrBox}>
        <QrCode value="https://hexarch.org/?book" size={108} color={shore.ink} background="#FFFFFF" />
        <Animated.View style={[styles.scan, loop(SCAN, 2200, { animationDirection: 'alternate', animationTimingFunction: 'ease-in-out' })]} />
      </View>
      <View style={{ gap: 8 }}>
        <T size={10} color={shore.ink3}>{t('Or type the code')}</T>
        <View style={styles.letters}>
          {[...'RFT8294'].map((letter, i) => (
            <Animated.View key={i} style={[styles.letter, loop(POP, 3200, { animationDelay: i * 120 })]}>
              <T size={14}>{letter}</T>
            </Animated.View>
          ))}
        </View>
        <View style={styles.faces}>
          {([1027, 1062, 1025] as const).map((id, i) => <Image key={id} source={photos[id]} style={[styles.face, i > 0 && { marginLeft: -6 }]} />)}
          <T size={10} color={shore.ink2} style={{ marginLeft: 6 }}>{t('{0} joined').replace('{0}', '48')}</T>
        </View>
      </View>
    </Art>
  );
}

/** the radar's sweep: a conic fade of 70 degrees, as thin wedges */
const WEDGES = Array.from({ length: 14 }, (_, i) => {
  const at = (deg: number) => `${(110 * Math.sin((deg * Math.PI) / 180)).toFixed(2)} ${(-110 * Math.cos((deg * Math.PI) / 180)).toFixed(2)}`;
  return { d: `M0 0L${at(290 + i * 5)}A110 110 0 0 1 ${at(295 + i * 5)}Z`, a: (0.34 * (i + 1)) / 14 };
});
const SPIN = { from: { transform: [{ rotate: '0deg' }] }, to: { transform: [{ rotate: '360deg' }] } };
const PING = { from: { transform: [{ scale: 0.8 }], opacity: 1 }, to: { transform: [{ scale: 1.45 }], opacity: 0 } };

export function RadarArt({ live }: ArtProps) {
  const { t } = useI18n();
  const { accent, tint, loop } = useArt(live);
  return (
    <Art style={{ backgroundImage: 'radial-gradient(circle at 50% 56%, #FFFFFF 0%, rgba(255,255,255,0) 70%)' }}>
      <View style={[styles.middle, { marginTop: -110 }]}>
        <View style={styles.radar}>
          <Svg width={220} height={220} viewBox="-110 -110 220 220">
            <G fill="none" stroke="rgba(111,152,150,0.5)" strokeWidth={1} strokeDasharray="4 3"><Circle r={28} /><Circle r={88} /></G>
            <Circle r={58} fill={tint(0.07)} stroke={tint(0.5)} strokeWidth={1.5} />
          </Svg>
          <Animated.View style={[StyleSheet.absoluteFill, loop(SPIN, 4000, { animationTimingFunction: 'linear' })]}>
            <Svg width={220} height={220} viewBox="-110 -110 220 220">
              {WEDGES.map((w, i) => <Path key={i} d={w.d} fill={tint(w.a)} />)}
            </Svg>
          </Animated.View>
          <View style={[styles.me, { backgroundColor: accent }]} />
        </View>
      </View>
      <View style={[styles.blip, { transform: [{ translateX: -44 }, { translateY: -26 }] }]}>
        <View>
          <Animated.View style={[styles.ping, { borderColor: tint(0.55) }, loop(PING, 2000, { animationTimingFunction: 'ease-out' })]} />
          <Image source={photos[1005]} style={styles.blipImg} />
        </View>
        <View style={styles.tag}><T size={9.5}>{t('%1 m · in', 40)}</T></View>
      </View>
      <View style={[styles.blip, { opacity: 0.6, transform: [{ translateX: 84 }, { translateY: 30 }] }]}>
        <Image source={photos[1040]} style={[styles.blipImg, { filter: [{ grayscale: 1 }] }]} />
        <View style={styles.tag}><T size={9.5}>{t('%1 m out', 180)}</T></View>
      </View>
      <Chip text={t('%1 album in range', 1)} style={{ left: 10, top: 10 }} />
    </Art>
  );
}

const FILES = [
  { photo: 1015, name: 'DSC04812.ARW', camera: 'Sony α7 IV', delay: 0, part: 0.8 },
  { photo: 1025, name: '_MG_0420.CR3', camera: 'Canon R6 II', delay: 600, part: 0.5 },
  { photo: 1027, name: 'IMG_2291.HEIC', camera: 'iPhone 17 Pro', delay: 1200, part: 0.25 },
] as const;
const FILL = { '0%': { transform: [{ scaleX: 0 }] }, '60%': { transform: [{ scaleX: 1 }] }, '100%': { transform: [{ scaleX: 1 }] } };

export function UploadArt({ live }: ArtProps) {
  const { accent, loop } = useArt(live);
  return (
    <Art style={styles.upArt}>
      {FILES.map((f) => (
        <View key={f.name} style={styles.row}>
          <Image source={photos[f.photo]} style={styles.rowImg} />
          <View style={{ flex: 1 }}>
            <T size={10.5}>{f.name}</T>
            <T size={9.5} bold={false} color={shore.ink3}>{f.camera}</T>
            <View style={styles.track}>
              <Animated.View style={[styles.fill, { backgroundImage: `linear-gradient(to right, ${shore.paper2}, ${accent})`, transform: [{ scaleX: f.part }] },
                loop(FILL, 4000, { animationDelay: f.delay, animationTimingFunction: cubicBezier(0.45, 0, 0.2, 1) })]} />
            </View>
          </View>
        </View>
      ))}
    </Art>
  );
}

const WINDOWS = [
  { pics: [1015, 1005, 1011], camera: 'Sony α7 IV', count: 86, left: '4%', top: 8, rot: '-6deg', delay: 0 },
  { pics: [1012, 1047, 1040], camera: 'Canon R6 II', count: 40, left: '31%', top: 24, rot: '3deg', delay: -1500 },
  { pics: [1027, 1062, 1025], camera: 'iPhone 17 Pro', count: 214, left: '57%', top: 12, rot: '-2deg', delay: -3000 },
] as const;

export function AlbumArt({ live }: ArtProps) {
  const { t } = useI18n();
  const { loop } = useArt(live);
  return (
    <Art>
      {WINDOWS.map((w) => (
        <Animated.View key={w.camera} style={[styles.win, { left: w.left, top: w.top, transform: [{ rotate: w.rot }] }, loop({
          from: { transform: [{ translateY: 0 }, { rotate: w.rot }] }, to: { transform: [{ translateY: -5 }, { rotate: w.rot }] },
        }, 4500, { animationDelay: w.delay, animationDirection: 'alternate', animationTimingFunction: 'ease-in-out' })]}>
          <View style={styles.pics}>
            <Image source={photos[w.pics[0]]} style={[styles.pic, { flex: 2, height: '100%' }]} />
            <View style={{ flex: 1, gap: 3 }}>
              <Image source={photos[w.pics[1]]} style={[styles.pic, { flex: 1 }]} />
              <Image source={photos[w.pics[2]]} style={[styles.pic, { flex: 1 }]} />
            </View>
          </View>
          <T size={10}>{w.camera}</T>
          <T size={9} bold={false} color={shore.ink3}>{t('%1 photos', w.count)}</T>
        </Animated.View>
      ))}
      <View style={styles.savedRow}>
        <View style={styles.saved}><T size={10.5} color={shore.print}>{t('%1 photos saved', 340)}</T></View>
      </View>
    </Art>
  );
}

const styles = StyleSheet.create({
  art: { height: ART_HEIGHT, borderRadius: 20, overflow: 'hidden', backgroundColor: shore.print },
  chip: { position: 'absolute', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.92)', boxShadow: '0px 4px 10px -6px rgba(20,51,46,0.4)' },
  // centred across, and (with a negative top margin of half its height) 56% down
  middle: { position: 'absolute', left: 0, right: 0, top: '56%', alignItems: 'center' },
  radar: { width: 220, height: 220, alignItems: 'center', justifyContent: 'center' },
  round: { borderRadius: 999 },
  handle: { position: 'absolute', right: -6, top: '50%', marginTop: -6, width: 12, height: 12, borderRadius: 6, backgroundColor: '#fff' },
  pin: { position: 'absolute', left: '50%', top: '56%', marginLeft: -13, marginTop: -23 },
  codeArt: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: 12 },
  qrBox: { width: 116, height: 116, borderRadius: 18, backgroundColor: '#fff', overflow: 'hidden', alignItems: 'center', justifyContent: 'center', boxShadow: '0px 14px 26px -14px rgba(20,51,46,0.45)' },
  scan: { position: 'absolute', left: 8, right: 8, top: 9, height: 2, borderRadius: 2, backgroundColor: '#6F9896', boxShadow: '0px 0px 12px 3px rgba(111,152,150,0.5)' },
  letters: { flexDirection: 'row', flexWrap: 'wrap', width: 108, gap: 4 },
  letter: { width: 24, height: 28, borderRadius: 8, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', boxShadow: 'inset 0px 0px 0px 1px rgba(20,51,46,0.1), 0px 3px 6px -4px rgba(20,51,46,0.3)' },
  faces: { flexDirection: 'row', alignItems: 'center' },
  face: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: '#fff' },
  me: { position: 'absolute', width: 12, height: 12, borderRadius: 6, boxShadow: '0px 0px 0px 3px #FFFFFF, 0px 2px 6px 3px rgba(20,51,46,0.2)' },
  blip: { position: 'absolute', left: '50%', top: '56%', marginLeft: -45, marginTop: -24, width: 90, alignItems: 'center', gap: 3 },
  blipImg: { width: 34, height: 34, borderRadius: 10, borderWidth: 2, borderColor: '#fff' },
  ping: { position: 'absolute', left: -4, top: -4, right: -4, bottom: -4, borderRadius: 12, borderWidth: 2 },
  tag: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 7, backgroundColor: '#fff', boxShadow: '0px 2px 6px -3px rgba(20,51,46,0.3)' },
  upArt: { justifyContent: 'center', gap: 7, paddingHorizontal: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 4, paddingLeft: 6, paddingRight: 9, borderRadius: 13, backgroundColor: 'rgba(255,255,255,0.9)', boxShadow: 'inset 0px 0px 0px 1px rgba(20,51,46,0.06), 0px 8px 16px -14px rgba(20,51,46,0.45)' },
  rowImg: { width: 30, height: 30, borderRadius: 8 },
  track: { height: 3, marginTop: 3, borderRadius: 2, backgroundColor: 'rgba(20,51,46,0.08)', overflow: 'hidden' },
  fill: { height: 3, borderRadius: 2, transformOrigin: 'left' },
  win: { position: 'absolute', width: '40%', maxWidth: 132, padding: 6, paddingBottom: 7, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.96)', boxShadow: '0px 14px 24px -14px rgba(20,51,46,0.5)' },
  pics: { flexDirection: 'row', gap: 3, height: 54, marginBottom: 5 },
  pic: { width: '100%', borderRadius: 6 },
  savedRow: { position: 'absolute', left: 0, right: 0, bottom: 10, alignItems: 'center' },
  saved: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 12, backgroundColor: shore.ink, boxShadow: '0px 8px 16px -8px rgba(20,51,46,0.6)' },
});
