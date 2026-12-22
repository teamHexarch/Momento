import { Children, createContext, isValidElement, useContext, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import {
  ActivityIndicator, Pressable, RefreshControl, StyleSheet, Text as RNText, TextInput, useWindowDimensions, View,
  type GestureResponderEvent, type StyleProp, type TextInputProps, type ViewStyle,
} from 'react-native';
import Animated, { useAnimatedProps, useAnimatedReaction, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, gutter, margin, radius, softEdge, space, type, type Palette } from '@/theme/tokens';
import { t } from '@/i18n';
import { useBackdropScroll } from './Backdrop';
import { useBarSpace } from './bars';
import { BubbleGuard, useInBubble } from './bubble';
import { IconButton } from './Button';
import { GlassBackground, GlassSurface } from './glass';
import { tick } from './haptics';
import { Icon, type IconName } from './Icon';
import { SoftEdges } from './SoftEdges';
import { Switch, useHeld } from './Switch';
import { Text } from './Text';
import { dropped } from './titleDrop';

/** inside a Screen's side margins, so an Empty doesn't add its own */
const Padded = createContext(false);

/**
 * Holding the page still: something on a Screen that a finger works directly (the Events globe and map) sets this to 1
 * while a finger is on it, and back to 0, so the page neither scrolls nor pulls to refresh under it (Audit #2 Issue 16).
 * Set on the UI thread, it stops the page before its own scrolling can take the touch. Null outside a scrolling Screen.
 */
const Hold = createContext<SharedValue<number> | null>(null);
export const usePageHold = () => useContext(Hold);

/** A screen's contents on the page's ground (Page, in Backdrop.tsx): scrolling, pull to refresh */
export function Screen({ children, refreshing, onRefresh, scroll = true, padded = true, style }: {
  children: ReactNode; refreshing?: boolean; onRefresh?: () => void; scroll?: boolean; padded?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const backdrop = useBackdropScroll();
  const bars = useBarSpace();
  const bubble = useInBubble();
  const held = useSharedValue(0);
  const [holding, setHolding] = useState(false);
  useAnimatedReaction(() => held.value > 0, (now, before) => { if (before !== null && now !== before) scheduleOnRN(setHolding, now); });
  const still = useAnimatedProps(() => ({ scrollEnabled: held.value === 0 }));
  const pad = {
    paddingHorizontal: padded ? (bubble ? gutter : margin(width)) : 0,
    paddingTop: bars.top + (bubble ? softEdge.start : padded ? space[4] : 0),
    paddingBottom: bars.bottom + (bubble ? softEdge.end : padded ? space[8] : 0),
  };
  const inside = <Padded.Provider value={padded}>{children}</Padded.Provider>;
  if (!scroll) return <View style={[{ flex: 1 }, pad, style]}>{inside}</View>;
  return (
    <SoftEdges {...(bubble ? softEdge : { start: 0, end: 0 })}>
    <Animated.ScrollView
      {...backdrop}
      fadingEdgeLength={bubble ? softEdge : 0}
      style={{ flex: 1 }}
      contentContainerStyle={[pad, { gap: space[4] }, style]}
      keyboardShouldPersistTaps="handled"
      animatedProps={still} scrollEnabled={!holding}
      refreshControl={onRefresh ? <RefreshControl enabled={!holding} refreshing={!!refreshing} onRefresh={onRefresh} tintColor={c.ink3} colors={[c.tide]} progressBackgroundColor={c.print} progressViewOffset={bars.top} /> : undefined}
    >
      <Hold.Provider value={held}>{inside}</Hold.Provider>
    </Animated.ScrollView>
    </SoftEdges>
  );
}

/**
 * A stack screen's own top bar (album, photo, forms): a glass back button, the title, optional right side. On a
 * pop-up's card (src/ui/bubble) it is the website's window header instead: the title, then the right side
 * and a close button. The card is below the status bar already, and the bar also holds the page while the card shrinks
 * away.
 */
export function TopBar({ title, heading, onBack, right }: {
  title?: string; onBack?: () => void; right?: ReactNode;
  /** in place of the title in a window: an album's name, which grows as the album is scrolled */
  heading?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const bubble = useInBubble();
  // a title that takes the heading's place for a while ("3 selected") keeps its height, so the page under it stays put
  const [high, setHigh] = useState(0);
  if (bubble) {
    return (
      <View style={styles.popupBar}>
        <BubbleGuard />
        <View style={[styles.heading, !heading && { minHeight: high, justifyContent: 'center' }]} onLayout={heading ? (e) => setHigh(e.nativeEvent.layout.height) : undefined}>{heading ?? <Text variant="windowTitle" accessibilityRole="header" style={dropped(type.windowTitle.fontSize, title)}>{title}</Text>}</View>
        <View style={styles.right}>
          {right}
          {onBack && <IconButton name="close" label={t('Close')} onPress={() => onBack()} />}
        </View>
      </View>
    );
  }
  return (
    <View style={[styles.topBar, { paddingTop: Math.max(insets.top, space[3]) + space[2], paddingHorizontal: margin(width) }]}>
      {onBack && <IconButton name="back" label={t('Back')} onPress={() => onBack()} />}
      <Text variant="title2" accessibilityRole="header" numberOfLines={1} style={[{ flex: 1 }, dropped(type.title2.fontSize, title)]}>{title}</Text>
      <View style={styles.right}>{right}</View>
    </View>
  );
}

/**
 * The website's panel in its computer glass: nearly solid print, 28 corners, a thick bright rim and a soft shadow.
 * `plain` is solid print with no rim (the website's dialogs). Plain views both, so lists can hold many.
 */
export function Card({ children, style, onPress, plain, accessibilityLabel }: {
  children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: (e: GestureResponderEvent) => void; plain?: boolean; accessibilityLabel?: string;
}) {
  const { c } = useTheme();
  const press = onPress && ((e: GestureResponderEvent) => { tick(); onPress(e); });
  if (!plain) {
    return (
      <GlassSurface variant="card" onPress={press} accessibilityLabel={accessibilityLabel} style={[styles.card, style]}>
        {children}
      </GlassSurface>
    );
  }
  const box = [styles.card, { borderRadius: radius.card, backgroundColor: c.print, boxShadow: c.css.cardShadow }, style];
  const body = <GlassBackground color={c.print}>{children}</GlassBackground>;
  if (!press) return <View style={box}>{body}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={press} style={({ pressed }) => [box, pressed && styles.pressed]}>
      {body}
    </Pressable>
  );
}

/** A green tick or red warning with its words, under a field or after a request (never colour alone) */
export function Message({ kind, text }: { kind: 'ok' | 'error'; text: string }) {
  const { c } = useTheme();
  const ink = kind === 'ok' ? c.msgOk : c.msgErr;
  return (
    <View style={styles.message} accessibilityLiveRegion="polite">
      <Icon name={kind === 'ok' ? 'check' : 'report'} size={15} color={ink} strokeWidth={2.4} />
      <Text variant="small" style={{ color: ink, fontFamily: fonts.bodySemibold, flex: 1 }}>{text}</Text>
    </View>
  );
}

/**
 * The star after a required field's name, inside the Text that holds the name (Audit #2, Issue 4). Give that Text
 * `accessibilityLabel={required(name)}`, so screen readers say "required" rather than "star"
 */
export function Star() {
  const { c } = useTheme();
  return <RNText style={{ color: c.danger }}>{' *'}</RNText>;
}
export const required = (label: string) => t('$1, required', label);

/** A labelled text field: the website's glass well, with the focus ring and messages. `style` is the input's */
export function Field({ label, hint, error, ok, right, inputRef, style, onFocus, onBlur, required: must, ...input }: TextInputProps & {
  /** leave out only where the title above already names the field (then give accessibilityLabel) */
  label?: string; hint?: string; error?: string | null; ok?: string | null; right?: ReactNode; inputRef?: Ref<ComponentRef<typeof TextInput>>;
  /** a star after the label, and "required" for screen readers */
  required?: boolean;
}) {
  const { c } = useTheme();
  const [focus, setFocus] = useState(false);
  const off = input.editable === false;
  const said = label && must ? required(label) : label;
  return (
    <View style={{ gap: 6 }}>
      {!!label && <Text accessibilityLabel={said} style={[styles.fieldLabel, { color: c.ink2 }]}>{label}{must && <Star />}</Text>}
      {/* a slab of the same liquid glass, its rim lit blue while typing in it, red when it needs fixing */}
      <GlassSurface variant="card" radius={radius.group} shadow={false} style={[styles.well, off && styles.faded]}>
        <TextInput
          ref={inputRef}
          // fainter than what's typed, so an example isn't taken for a value (Audit #2, Issue 3); still 4.5:1 on the well
          placeholderTextColor={c.disabledInk}
          selectionColor={c.focus}
          accessibilityLabel={said}
          accessibilityHint={error ?? hint}
          {...input}
          onFocus={(e) => { setFocus(true); onFocus?.(e); }}
          onBlur={(e) => { setFocus(false); onBlur?.(e); }}
          style={[styles.input, { color: c.ink }, input.multiline && styles.multiline, style]}
        />
        {right}
        {(focus || !!error) && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius.group, boxShadow: fieldRim(c, focus, !!error) }]} />}
      </GlassSurface>
      {error ? <Message kind="error" text={error} /> : ok ? <Message kind="ok" text={ok} /> : !!hint && <Text variant="caption" tone="ink3">{hint}</Text>}
    </View>
  );
}

function fieldRim(c: Palette, focus: boolean, error: boolean) {
  if (error) return `inset 0px 0px 0px 2px ${c.msgErr}`;
  return `inset 0px 0px 0px 2px ${c.focus}, 0px 0px 0px 4px ${c.focusHalo}`;
}

/** The hairline between rows, starting where their words do: `after` is how far an icon or picture pushes those in */
export function Divider({ after = 0 }: { after?: number }) {
  const { c } = useTheme();
  return <View style={[styles.divider, { marginStart: space[4] + after, backgroundColor: c.scheme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(20,51,46,0.09)' }]} />;
}

type RowProps = {
  icon?: IconName; title: string; detail?: string; onPress?: (e: GestureResponderEvent) => void; right?: ReactNode; danger?: boolean;
  /** the icon chip's colour (the website's coloured chips); the page's deeper paper by default */
  chip?: string;
  /** one of a set of choices (a radio row); the chosen one gets a tick */
  selected?: boolean;
  /** more under the detail (a status line) */
  children?: ReactNode;
};

/** A row in a list (settings, menus): icon chip, title, detail, and what sits on the right */
export function Row({ icon, title, detail, onPress, right, danger, chip, selected, children }: RowProps) {
  const { c } = useTheme();
  const choice = selected !== undefined;
  const body = (
    <>
      {icon && <Chip icon={icon} chip={chip} danger={danger} />}
      <View style={styles.text}>
        <Text style={[styles.title, danger && { color: c.danger }]}>{title}</Text>
        {!!detail && <Text style={[styles.detail, { color: c.ink2 }]}>{detail}</Text>}
        {children}
      </View>
      {right ?? (choice ? <View style={[styles.tick, !selected && styles.hidden]}><Icon name="check" size={20} color={c.link} strokeWidth={2.4} /></View>
        : onPress ? <Icon name="forward" size={18} color={c.ink3} /> : null)}
    </>
  );
  if (!onPress) return <View style={styles.row}>{body}</View>;
  return (
    <Pressable
      accessibilityRole={choice ? 'radio' : 'button'} accessibilityState={choice ? { checked: selected } : undefined}
      onPress={(e) => { tick(); onPress(e); }} unstable_pressDelay={60}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.track }]}
    >
      {body}
    </Pressable>
  );
}

/**
 * The tile behind a row's icon. On paper2, as the empty state's icon: the old faint wash (c.track, 7%) was so light on a
 * card it looked like a mistake (Audit #2 Issue 24). paper2 is a step deeper than the card by day and by night.
 */
function Chip({ icon, chip, danger }: { icon: IconName; chip?: string; danger?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={[styles.chip, { backgroundColor: chip ?? c.paper2 }]}>
      <Icon name={icon} size={19} color={danger ? c.danger : chip ? '#31413D' : c.ink} strokeWidth={2} />
    </View>
  );
}

/** A row with the website's switch and its On / Off word. The whole row toggles. Return the save's promise from onChange */
export function SwitchRow({ title, detail, value, onChange, disabled, icon, chip }: {
  title: string; detail?: string; value: boolean; onChange: (v: boolean) => unknown; disabled?: boolean; icon?: IconName; chip?: string;
}) {
  const { c } = useTheme();
  const [on, set] = useHeld(value, onChange);
  const [pressed, setPressed] = useState(false);
  return (
    <View style={[styles.row, pressed && { backgroundColor: c.track }]}>
      {/* beside the switch, not around it, so one touch never toggles twice; screen readers get the switch alone */}
      <Pressable
        accessible={false} importantForAccessibility="no-hide-descendants" disabled={disabled} unstable_pressDelay={60}
        onPressIn={() => setPressed(true)} onPressOut={() => setPressed(false)} onPress={() => { tick(); set(!on); }}
        style={styles.toggle}
      >
        {icon && <Chip icon={icon} chip={chip} />}
        <View style={styles.text}>
          <Text style={styles.title}>{title}</Text>
          {!!detail && <Text style={[styles.detail, { color: c.ink2 }]}>{detail}</Text>}
        </View>
        <Text style={[styles.state, { color: on ? c.link : c.ink2 }]}>{on ? t('On') : t('Off')}</Text>
      </Pressable>
      <Switch value={on} onChange={set} disabled={disabled} label={title} hint={detail} />
    </View>
  );
}

/** A group of rows on one card, under the website's section heading, with an optional note below */
export function Section({ title, note, children }: { title?: string; note?: string; children: ReactNode }) {
  const bubble = useInBubble();
  return (
    // in a window a heading stays smaller than the window's own title; the next section starts a step further down
    <View style={[{ gap: space[3] }, bubble && { marginBottom: space[2] }]}>
      {!!title && <Text variant={bubble ? 'title2' : 'title'} accessibilityRole="header">{title}</Text>}
      <Card style={styles.list}>
        {Children.toArray(children).map((child, i) => (
          <View key={i}>
            {i > 0 && <Divider after={isValidElement<{ icon?: IconName }>(child) && child.props.icon ? ICON_ROW : 0} />}
            {child}
          </View>
        ))}
      </Card>
      {!!note && <Text variant="small" tone="ink2" >{note}</Text>}
    </View>
  );
}

export function Loading({ label }: { label?: string }) {
  const { c } = useTheme();
  return (
    <View style={styles.center} accessibilityRole="progressbar" accessibilityLabel={label}>
      <ActivityIndicator color={c.ink2} size="large" />
      {!!label && <Text tone="ink3">{label}</Text>}
    </View>
  );
}

/** The website's empty state: a card with a serif title, a few words and what to do next */
export function Empty({ icon = 'image', title, detail, children, flush }: { /** in a list that has the margins already */ flush?: boolean; icon?: IconName; title: string; detail?: string; children?: ReactNode }) {
  const { c } = useTheme();
  const padded = useContext(Padded);
  return (
    <View style={[styles.empty, (padded || flush) && styles.flush]}>
      <Card style={styles.emptyCard}>
        <View style={[styles.emptyIcon, { backgroundColor: c.paper2 }]}>
          <Icon name={icon} size={22} strokeWidth={2} />
        </View>
        <Text variant="title2" accessibilityRole="header">{title}</Text>
        {!!detail && <Text tone="ink2">{detail}</Text>}
        {!!children && <View style={styles.emptyActions}>{children}</View>}
      </Card>
    </View>
  );
}

export function Pill({ text, tone = 'ink2', bg, dot }: { text: string; tone?: 'ink2' | 'tide' | 'danger' | 'link'; bg?: string; dot?: string }) {
  const { c } = useTheme();
  return (
    <View style={[styles.pill, { backgroundColor: bg ?? c.paper2 }]}>
      {!!dot && <View style={[styles.dot, { backgroundColor: dot }]} />}
      <Text variant="caption" tone={tone} style={{ fontFamily: fonts.bodySemibold }}>{text}</Text>
    </View>
  );
}

/** a row's icon tile */
const CHIP = 35;
/** how far that pushes a row's words in (for a Divider between rows with icons) */
export const ICON_ROW = CHIP + space[3];

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingBottom: space[2], minHeight: 44 },
  right: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  popupBar: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingTop: gutter, paddingBottom: space[2], paddingHorizontal: gutter },
  heading: { flex: 1 },
  card: { padding: space[4] },
  pressed: { transform: [{ scale: 0.985 }] },
  message: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  fieldLabel: { fontFamily: fonts.bodySemibold, fontSize: 13, lineHeight: 18 },
  well: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.group },
  faded: { opacity: 0.55 },
  input: { flex: 1, minHeight: 48, paddingHorizontal: space[4], paddingVertical: space[2], fontFamily: fonts.bodyMedium, fontSize: 16 },
  multiline: { minHeight: 136, paddingVertical: space[3], textAlignVertical: 'top' },
  divider: { height: 1, marginEnd: space[4] },
  list: { paddingHorizontal: 0, paddingVertical: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[4], minHeight: 60, paddingVertical: space[3], borderRadius: radius.menu },
  toggle: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[3] },
  chip: { width: CHIP, height: CHIP, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
  title: { fontFamily: fonts.bodySemibold, fontSize: 16, lineHeight: 21, letterSpacing: -0.16 },
  detail: { fontFamily: fonts.body, fontSize: 14.5, lineHeight: 20 },
  tick: { width: 20 },
  hidden: { opacity: 0 },
  state: { fontFamily: fonts.bodySemibold, fontSize: 15, lineHeight: 20 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[3], padding: space[6] },
  empty: { flexGrow: 1, justifyContent: 'center', alignSelf: 'stretch', padding: gutter },
  flush: { padding: 0 },
  emptyCard: { padding: gutter, gap: space[3], alignItems: 'flex-start' },
  emptyIcon: { width: 42, height: 42, borderRadius: radius.group, alignItems: 'center', justifyContent: 'center' },
  emptyActions: { gap: space[3], alignItems: 'flex-start', marginTop: space[3], alignSelf: 'stretch' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'flex-start' },
  dot: { width: 7, height: 7, borderRadius: 4 },
});
