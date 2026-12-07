import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, size } from '@/theme/tokens';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

type Kind = 'primary' | 'glass' | 'danger' | 'plain';

/**
 * The site's buttons: primary is the "bead" (orange by day, pearl by night), glass is the clear pill, danger
 * is for deleting, plain is a text link. Every button is at least 44 points tall (the tap target).
 */
export function Button({
  title, onPress, kind = 'primary', icon, busy, disabled, big, small, style, accessibilityLabel,
}: {
  title: string; onPress?: () => void; kind?: Kind; icon?: IconName; busy?: boolean; disabled?: boolean;
  big?: boolean; small?: boolean; style?: StyleProp<ViewStyle>; accessibilityLabel?: string;
}) {
  const { c } = useTheme();
  const off = disabled || busy;
  const bg = kind === 'primary' ? c.bead[1] : kind === 'danger' ? c.danger : kind === 'glass' ? c.glass : 'transparent';
  const ink = kind === 'primary' ? c.beadInk : kind === 'danger' ? (c.scheme === 'dark' ? '#2A0A08' : '#FFFFFF') : kind === 'plain' ? c.link : c.ink;
  const h = big ? size.btnLg : small ? size.btnSm : size.btn;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      disabled={off}
      onPress={() => { Haptics.selectionAsync().catch(() => {}); onPress?.(); }}
      hitSlop={small ? 6 : 0}
      style={({ pressed }) => [
        styles.base,
        { height: h, paddingHorizontal: small ? 14 : 22, backgroundColor: bg, opacity: off ? 0.55 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] },
        kind === 'glass' && { borderWidth: StyleSheet.hairlineWidth, borderColor: c.rule },
        kind === 'primary' && { shadowColor: c.scheme === 'dark' ? '#DCEBFF' : '#EE8628', shadowOpacity: 0.5, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 3 },
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={ink} /> : (
        <View style={styles.row}>
          {icon && <Icon name={icon} size={small ? 16 : 20} color={ink} />}
          <Text variant={small ? 'small' : 'bodyStrong'} style={{ color: ink }} numberOfLines={1}>{title}</Text>
        </View>
      )}
    </Pressable>
  );
}

/** A round icon-only button (header, toolbars) */
export function IconButton({ name, onPress, label, color, size: s = 24, badge, style }: {
  name: IconName; onPress?: () => void; label: string; color?: string; size?: number; badge?: number; style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8}
      style={({ pressed }) => [styles.icon, { backgroundColor: pressed ? c.paper2 : 'transparent' }, style]}
    >
      <Icon name={name} size={s} color={color} />
      {!!badge && (
        <View style={[styles.badge, { backgroundColor: c.cherry }]}>
          <Text variant="caption" style={{ color: '#fff', fontSize: 10, lineHeight: 13 }}>{badge > 99 ? '99+' : badge}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  icon: { width: size.tap, height: size.tap, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 4, right: 2, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 3, alignItems: 'center', justifyContent: 'center' },
});
