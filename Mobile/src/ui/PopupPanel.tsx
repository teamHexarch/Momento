import { type ViewProps } from 'react-native';
import { radius as radii } from '@/theme/tokens';
import { GlassBackground, GlassSurface } from './glass';

/**
 * The one pane every small pop-up stands on (menus, dialogs, the date picker, sheets, How it works), over `c.backdrop`:
 * liquid glass that bends the page's water under a wash dense enough to read on. It looks at the water alone, not at a
 * picture of the screen, so the page's words never smear through it. Size, padding and layout come from `style`.
 */
export function PopupPanel({ radius = radii.popup, style, children, ...rest }: ViewProps & { radius?: number }) {
  return (
    <GlassBackground color={null}>
      <GlassSurface variant="menu" radius={radius} swell={false} {...(rest as object)} style={style}>{children}</GlassSurface>
    </GlassBackground>
  );
}
