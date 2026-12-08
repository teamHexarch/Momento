import { useState, type ReactNode } from 'react';
import { Image, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { cubicBezier } from 'react-native-reanimated';
import Svg, { Path, Rect } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, margin, shore, space } from '@/theme/tokens';
import { useI18n } from '@/i18n';
import { Icon, type IconName } from '@/ui/Icon';
import { Card } from '@/ui/Layout';
import { Slider } from '@/ui/Slider';
import { Text } from '@/ui/Text';
import { Compare } from './Compare';
import { photos } from './photos';
import { Pin } from './Pin';
import { Divider } from './Section';
import { GrowLine, Hairline, RiseIn, useOnScreen } from './scroll';

export function Features({ focused }: { focused: boolean }) {
  const { t } = useI18n();
  const { width, height } = useWindowDimensions();
  const inner = width - 2 * margin(width) - 2 * PAD;
  const items: { icon: IconName; title: string; text: string }[] = [
    { icon: 'users', title: t('Your people, in one place'), text: t('Start a group for the friends you share with most. Everyone in it sees every album shared with it, and new people join with an invite link, QR code or album code.') },
    { icon: 'radar', title: t('Events near you'), text: t('Scan the map for public events happening around you, or search any town. Turn on alerts and Momento tells you when one starts nearby.') },
    { icon: 'bookmark', title: t('Keep the ones you love'), text: t('Bookmark your favourite photos and save albums you want to come back to. They all wait on the Bookmarked tab in My albums.') },
  ];
  return (
    <View style={[styles.section, { paddingTop: height * 0.09, paddingHorizontal: margin(width) }]}>
      <Divider label={t('Features')} />
      <Zone size={Math.min(inner, 400)} focused={focused} />

      <RiseIn>
        <Card style={styles.list}>
          {items.map((item, i) => (
            <View key={item.icon}>
              {i > 0 && <Hairline />}
              <Item {...item} />
            </View>
          ))}
        </Card>
      </RiseIn>

      <RiseIn>
        <Card style={styles.panel}>
          <Heading title={t('Every pixel,{0}as it was shot').replace('{0}', '\n')} text={t('Chat apps shrink your photos to save space. Momento keeps your photos at full quality, so the album looks as good as the camera that took it.')} />
          <Well>
            <Text style={styles.label}>{t('Full-quality photos')}</Text>
            <Formats />
            <Text tone="ink2" style={styles.small}>{t('Camera RAW files are kept as full-size, high-quality JPEGs.')}</Text>
          </Well>
          <Compare size={Math.min(inner, 440)} />
        </Card>
      </RiseIn>
    </View>
  );
}

function Heading({ title, text }: { title: string; text: string }) {
  return (
    <>
      <Text variant="title" accessibilityRole="header">{title}</Text>
      <Text tone="ink2" style={styles.lede}>{text}</Text>
      <GrowLine style={styles.grow} />
    </>
  );
}

/** The inset glass panel inside a card (.zone-ctrl, .qc-files) */
function Well({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={[styles.well, { backgroundColor: c.scheme === 'dark' ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.35)', boxShadow: `${c.css.rimIn}, ${c.css.drop}` }]}>
      {children}
    </View>
  );
}

function Item({ icon, title, text }: { icon: IconName; title: string; text: string }) {
  const { c } = useTheme();
  return (
    <View style={styles.item}>
      <View style={[styles.icon, { backgroundColor: c.scheme === 'dark' ? 'rgba(238,243,242,0.09)' : shore.paper2 }]}>
        <Icon name={icon} size={24} />
      </View>
      <Text variant="title2" accessibilityRole="header" style={styles.itemTitle}>{title}</Text>
      <Text tone="ink2" style={styles.small}>{text}</Text>
    </View>
  );
}

function Formats() {
  const { c } = useTheme();
  const bg = c.scheme === 'dark' ? 'rgba(238,243,242,0.09)' : shore.paper2;
  return (
    <View style={styles.formats}>
      {[['ARW', 'Sony'], ['CR3', 'Canon'], ['HEIC', 'iPhone'], ['ProRAW', 'iPhone Pro']].map(([kind, make]) => (
        <View key={kind} style={[styles.format, { backgroundColor: bg }]}>
          <Text style={styles.kind}>{kind}</Text>
          <Text tone="ink2" style={styles.make}>{make}</Text>
        </View>
      ))}
    </View>
  );
}

// ---- The sharing zone: 25 m at the left end of the slider to 1 km at the right ----
const metres = (v: number) => Math.round((25 * 40 ** (v / 100)) / 5) * 5;
const distance = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`);
const reach = (v: number) => 0.12 + (v / 100) * 0.72;
const GUESTS = [
  { v: 10, a: 40, photo: 1027 }, { v: 22, a: 200, photo: 1062 }, { v: 31, a: 120, photo: 1025 },
  { v: 38, a: 300, photo: 1005 }, { v: 52, a: 15, photo: 1011 }, { v: 63, a: 160, photo: 91 },
  { v: 74, a: 250, photo: 1012 }, { v: 86, a: 95, photo: 1040 }, { v: 96, a: 330, photo: 1047 },
] as const;
const PING = { from: { transform: [{ scale: 0.2 }], opacity: 0.9 }, to: { transform: [{ scale: 1 }], opacity: 0 } };

function Zone({ size, focused }: { size: number; focused: boolean }) {
  const { t } = useI18n();
  const [value, setValue] = useState(40);
  const joined = GUESTS.filter((g) => g.v <= value).length;
  const [before, after = ''] = t('{0} of {1} guests can join').replace('{1}', String(GUESTS.length)).split('{0}');
  return (
    <RiseIn>
      <Card style={styles.panel}>
        <Heading title={t('Only the people{0}who were there').replace('{0}', '\n')} text={t('Want it kept to the people at the venue? Turn on the venue check for an event, and guests can join only while they’re there, so a wedding album never fills with strangers’ photos.')} />
        <Well>
          <View style={styles.zoneTop}>
            <Text style={styles.label}>{t('Sharing zone')}</Text>
            <Text style={styles.out}>{distance(metres(value))}</Text>
          </View>
          <Slider label={t('Sharing zone')} valueText={distance(metres(value))} value={value} onChange={setValue} />
          <Text tone="ink2" style={styles.count}>{before}<Text style={styles.countNo}>{joined}</Text>{after}</Text>
        </Well>
        <ZoneMap size={size} value={value} focused={focused} />
      </Card>
    </RiseIn>
  );
}

function ZoneMap({ size, value, focused }: { size: number; value: number; focused: boolean }) {
  const { c, still } = useTheme();
  const { t } = useI18n();
  const { ref, seen, onLayout } = useOnScreen();
  // on a small map everything is drawn a little closer to the middle, so the "… out" tags stay on it
  const half = (size / 2) * (size < 380 ? 0.84 : 1);
  const r = reach(value) * half;
  const move = {
    transitionProperty: ['width', 'height', 'left', 'top'],
    transitionDuration: still ? 0 : 450,
    transitionTimingFunction: cubicBezier(0.2, 0.8, 0.2, 1),
  } as object;
  return (
    <Animated.View ref={ref} onLayout={onLayout} collapsable={false} importantForAccessibility="no-hide-descendants" style={[styles.map, { width: size, height: size }]}>
      <Svg width={size} height={size} viewBox="0 0 400 400">
        <Rect x={250} y={-20} width={190} height={120} rx={40} fill={shore.paper2} opacity={0.55} />
        <Path d="M-20 300 Q 140 250 240 315 T 430 290" stroke="#6F9896" strokeOpacity={0.35} strokeWidth={22} fill="none" />
        <Path d="M0 120H400M150 0V400M310 0L260 400M0 210L400 190" stroke="#fff" strokeWidth={9} fill="none" strokeLinecap="round" />
        <Path d="M70 0V400M0 60H400M0 360H400M360 0V400" stroke="#fff" strokeWidth={3.5} fill="none" opacity={0.8} />
      </Svg>
      <Animated.View style={[styles.ring, move, {
        width: 2 * r, height: 2 * r, left: size / 2 - r, top: size / 2 - r,
        backgroundImage: 'radial-gradient(circle, rgba(154,96,61,0.25) 0%, rgba(154,96,61,0.08) 72%)',
        boxShadow: c.scheme === 'dark' ? 'inset 0px 0px 0px 2.5px #2F7F77' : 'inset 0px 0px 0px 2px #94450A',
      }]}>
        {!still && <Animated.View style={[styles.ping, { animationName: PING, animationDuration: '3s', animationIterationCount: 'infinite', animationTimingFunction: 'ease-out', animationPlayState: seen && focused ? 'running' : 'paused' }]} />}
      </Animated.View>
      {GUESTS.map((g) => {
        const inside = g.v <= value;
        const x = size / 2 + Math.cos((g.a * Math.PI) / 180) * reach(g.v) * half;
        const y = size / 2 + Math.sin((g.a * Math.PI) / 180) * reach(g.v) * half;
        return (
          <Animated.View key={g.photo} style={[styles.guest, { left: x - 40, top: y - 17, opacity: inside ? 1 : 0.5 }, {
            transitionProperty: 'opacity', transitionDuration: still ? 0 : 400,
          }]}>
            <View style={[styles.face, { transform: [{ scale: inside ? 1 : 0.88 }], boxShadow: inside
              ? '0px 0px 0px 2.5px #FFFFFF, 0px 0px 0px 5px #94450A, 0px 6px 14px 1px rgba(20,51,46,0.4)'
              : '0px 0px 0px 2.5px #FFFFFF, 0px 6px 14px -4px rgba(20,51,46,0.4)' }]}>
              <Image source={photos[g.photo]} style={[styles.faceImg, !inside && { filter: [{ grayscale: 1 }] }]} />
            </View>
            {!inside && (
              <View style={styles.away}>
                <Text allowFontScaling={false} numberOfLines={1} style={styles.awayText}>{t('%1 m out', metres(g.v) - metres(value))}</Text>
              </View>
            )}
          </Animated.View>
        );
      })}
      <View style={[styles.pin, { left: size / 2 - 18, top: size / 2 - 31 }]}><Pin size={36} /></View>
    </Animated.View>
  );
}

const PAD = 28;
const styles = StyleSheet.create({
  section: { gap: 26, paddingBottom: space[8] },
  panel: { padding: PAD },
  list: { padding: space[2] },
  lede: { marginTop: 18, fontSize: 17, lineHeight: 28 },
  grow: { marginTop: 22 },
  well: { marginTop: 26, marginBottom: space[8], paddingHorizontal: space[5], paddingVertical: 18, borderRadius: 22 },
  label: { fontFamily: fonts.bodySemibold, fontSize: 17, lineHeight: 24 },
  zoneTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space[3] },
  out: { fontFamily: fonts.bodySemibold, fontSize: 24, lineHeight: 30, letterSpacing: -0.7, fontVariant: ['tabular-nums'] },
  count: { marginTop: 2, fontSize: 16, lineHeight: 24 },
  countNo: { fontFamily: fonts.bodySemibold, fontSize: 17.5 },
  item: { paddingHorizontal: 22, paddingTop: space[6], paddingBottom: 26 },
  icon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  itemTitle: { marginTop: 18, marginBottom: space[2] },
  small: { fontSize: 15, lineHeight: 24 },
  formats: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], marginTop: space[3], marginBottom: 14 },
  format: { flexDirection: 'row', alignItems: 'baseline', gap: 6, paddingHorizontal: 13, paddingVertical: 6, borderRadius: 999 },
  kind: { fontFamily: fonts.bodySemibold, fontSize: 13.5, lineHeight: 18 },
  make: { fontFamily: fonts.bodySemibold, fontSize: 11.5, lineHeight: 16 },
  map: { alignSelf: 'center', borderRadius: 32, overflow: 'hidden', backgroundColor: shore.paper, boxShadow: '0px 20px 40px -20px rgba(20,51,46,0.35)' },
  ring: { position: 'absolute', borderRadius: 999 },
  ping: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 999, borderWidth: 2, borderColor: 'rgba(154,96,61,0.5)' },
  guest: { position: 'absolute', width: 80, alignItems: 'center' },
  face: { width: 34, height: 34, borderRadius: 17 },
  faceImg: { width: 34, height: 34, borderRadius: 17 },
  away: { position: 'absolute', top: 40, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 7, backgroundColor: '#fff' },
  awayText: { fontFamily: fonts.bodySemibold, fontSize: 10, lineHeight: 13, color: '#94450A' },
  pin: { position: 'absolute' },
});
