import { View, type ViewProps } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radius as radii } from '@/theme/tokens';
import { GlassBackground } from './glass';

/**
 * The one pane every pop-up stands on (How it works, the pages that open over the app, menus, dialogs, sheets), over
 * `c.backdrop`: thick glass in the menu's colour with a bright rim. Nothing behind it is bent or pictured, so words
 * on it stay clean, and it is plain views, so a tall one costs no more than a small one. Size, padding and layout
 * come from `style`.
 */
export function PopupPanel({ radius = radii.popup, style, children, ...rest }: ViewProps & { radius?: number }) {
  const { c } = useTheme();
  const rim = c.scheme === 'dark'
    ? 'inset 0px 0px 0px 1px rgba(255,255,255,0.14), inset 0px 1.5px 0px rgba(255,255,255,0.22), 0px 24px 56px -20px rgba(0,0,0,0.7)'
    : 'inset 0px 0px 0px 1.5px rgba(255,255,255,0.95), inset 0px -6px 10px -6px rgba(255,255,255,0.9), 0px 24px 56px -20px rgba(0,0,0,0.5)';
  return (
    <View {...rest} style={[{ borderRadius: radius, backgroundColor: c.lg.menu, backgroundImage: c.lg.menuFace, boxShadow: rim }, style]}>
      <GlassBackground color={c.lg.menu}>{children}</GlassBackground>
    </View>
  );
}
