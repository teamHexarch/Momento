import { ActivityIndicator, I18nManager, Pressable, StyleSheet, View, type GestureResponderEvent, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, size, space } from '@/theme/tokens';
import { GlassSurface, glassInk, type GlassVariant } from './glass';
import { tick } from './haptics';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type ButtonKind = 'primary' | 'glass' | 'tinted' | 'danger' | 'dangerGlass' | 'plain';
const GLASS: Record<Exclude<ButtonKind, 'plain'>, GlassVariant> = { primary: 'primary', glass: 'clear', tinted: 'tinted', danger: 'danger', dangerGlass: 'clear' };

/**
 * The site's buttons, in its computer glass:
 *   primary      the one main action on a screen (orange by day, moon white by night)
 *   glass        every other action (clear glass)
 *   tinted       deep green, for the daylight objects (the QR card)
 *   danger       solid red, the final delete
 *   dangerGlass  a destructive action that still asks first (Delete my account, Remove): clear, red edge and words
 *   plain        a text link
 * 44 tall, 52 with `big` (the hero), 32 with `small` (inside rows; the tap target stays 44).
 */
export function Button({
  title, onPress, kind = 'primary', icon, busy, disabled, big, small, style, accessibilityLabel, accessibilityHint, surface, selected,
}: {
  title: string; onPress?: (e: GestureResponderEvent) => void; kind?: ButtonKind; icon?: IconName; busy?: boolean; disabled?: boolean;
  /** one of a pair of equal choices that is the one showing (Sign up | Log in): a thin outline, nothing heavier */
  selected?: boolean;
  big?: boolean; small?: boolean; style?: StyleProp<ViewStyle>; accessibilityLabel?: string; accessibilityHint?: string;
  /** what the glass sits on, when that isn't the page or a Card (see GlassSurface) */
  surface?: string;
}) {
  const { c } = useTheme();
  const off = !!(disabled || busy);
  const ink = kind === 'plain' ? c.link : kind === 'dangerGlass' ? c.danger : glassInk(GLASS[kind], c);
  const press = (e: GestureResponderEvent) => { tick(); onPress?.(e); };
  const body = (
    <>
      <View style={[styles.row, !icon && styles.wide, busy && styles.hidden]}>
        {icon && <Icon name={icon} size={small ? 16 : 18} color={ink} strokeWidth={2} />}
        <Text variant={big ? 'buttonLg' : small ? 'buttonSm' : 'button'} style={[{ color: ink, flexShrink: 1 }, !icon && styles.words]} numberOfLines={I18nManager.isRTL ? 1 : 2} ellipsizeMode={I18nManager.isRTL ? 'clip' : 'tail'}>{I18nManager.isRTL && icon ? `${title}\u00A0\u00A0` : title}</Text>
      </View>
      {busy && <ActivityIndicator color={ink} style={StyleSheet.absoluteFill} />}
    </>
  );
  const a11y = {
    accessibilityRole: 'button' as const, accessibilityLabel: accessibilityLabel ?? title, accessibilityHint,
    accessibilityState: { disabled: off, busy: !!busy, selected }, hitSlop: small ? 6 : 0,
  };
  const box: StyleProp<ViewStyle> = [styles.base, { minHeight: big ? size.btnLg : small ? size.btnSm : size.btn, paddingHorizontal: small ? 14 : space[5], paddingVertical: 4 }];

  if (kind === 'plain') {
    return (
      <Pressable {...a11y} disabled={off} onPress={press} style={({ pressed }) => [box, { opacity: disabled ? 0.45 : pressed ? 0.6 : 1 }, style]}>
        {body}
      </Pressable>
    );
  }
  return (
    // busy keeps its full colour: only a disabled button fades
    <GlassSurface {...a11y} variant={GLASS[kind]} surface={surface} disabled={off} onPress={press} style={[box, busy && !disabled && styles.solid, style]}>
      {kind === 'dangerGlass' && <View pointerEvents="none" style={[styles.edge, { borderColor: c.danger }]} />}
      {selected && kind !== 'dangerGlass' && <View pointerEvents="none" style={[styles.edge, styles.chosen, { borderColor: c.tide }]} />}
      {body}
    </GlassSurface>
  );
}

/** What glass lies on over a photo or the camera: see-through and dark in both themes (design.css --g-hud) */
const HUD = { surface: 'rgba(10,26,31,0.6)', color: '#0A1A1F' };

/**
 * A round icon-only button: a 44 glass circle (header, toolbars). `size` is the icon's. `bare` drops the glass, for
 * rows and lists (the default under 20), since every pane of glass costs a little. A white icon gets dark see-through
 * glass, for buttons over photos. `active` fills it teal (a bookmark that is on).
 */
export function IconButton({ name, onPress, label, color, size: s = 22, badge, style, diameter = size.tap, bare = s < 20, active, disabled }: {
  name: IconName; onPress?: (e: GestureResponderEvent) => void; label: string; color?: string; size?: number; badge?: number; style?: StyleProp<ViewStyle>;
  diameter?: number; bare?: boolean; active?: boolean; disabled?: boolean;
}) {
  const { c } = useTheme();
  const over = /^#f{3}(f{3})?$/i.test(color ?? '');
  const press = (e: GestureResponderEvent) => { tick(); onPress?.(e); };
  const body = (
    <>
      <Icon name={name} size={s} color={color ?? (active ? c.lg.controlInk : c.ink)} />
      {!!badge && (
        <View style={[styles.badge, { backgroundColor: c.cherry }]}>
          <Text variant="caption" style={styles.badgeText}>{badge > 99 ? '99+' : badge}</Text>
        </View>
      )}
    </>
  );
  const a11y = {
    accessibilityRole: 'button' as const, accessibilityLabel: badge ? `${label}, ${badge}` : label,
    accessibilityState: { disabled: !!disabled, selected: active }, hitSlop: diameter < size.tap ? (size.tap - diameter) / 2 : 4,
  };
  const box: StyleProp<ViewStyle> = [styles.base, { width: diameter, height: diameter }];
  if (bare) {
    return (
      <Pressable {...a11y} disabled={disabled} onPress={press} style={({ pressed }) => [box, pressed && { backgroundColor: c.track }, disabled && styles.faded, style]}>
        {body}
      </Pressable>
    );
  }
  return (
    <GlassSurface {...a11y} {...(over ? HUD : null)} {...(active ? { color: c.lg.control } : null)} variant={active ? 'tinted' : 'clear'} disabled={disabled} onPress={press} style={[box, style]}>
      {body}
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  // Android measures words the app's font has no letters for (Arabic) narrower than it draws them, and cuts them off
  // with room to spare: a label on its own gets the button's whole width, one beside an icon two spaces more
  wide: { alignSelf: 'stretch', justifyContent: 'center' },
  words: { flexGrow: 1, textAlign: 'center' },
  hidden: { opacity: 0 },
  solid: { opacity: 1 },
  faded: { opacity: 0.45 },
  chosen: { borderWidth: 1.5, opacity: 0.9 },
  edge: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: radius.pill, borderWidth: 1, opacity: 0.6 },
  badge: { position: 'absolute', top: -1, end: -1, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#FFFFFF', fontSize: 10, lineHeight: 13 },
});
