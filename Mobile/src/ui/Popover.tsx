import { useEffect, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions, type View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { radius as radii } from '@/theme/tokens';
import { t } from '@/i18n';
import { PopupPanel } from './PopupPanel';
import { SCREEN_LEFT } from './rtl';
import { useLift } from './useLift';

type Rect = { x: number; y: number; w: number; h: number };
const GAP = 10;
const EDGE = 12;

/**
 * A small pane of glass that lifts in from the control that opens it and back toward it, as Menu does, for
 * things that aren't a list (the photo's emoji bar). It shows while `open`; a tap beside it or Android's back asks to
 * close (`onClose`), and it lifts away once `open` goes false. It stands over the control when the control is in the
 * bottom half of the screen, under it in the top half, lined up on its middle as far as the screen's edges allow.
 */
export function Popover({ anchor, open, onClose, label, children }: {
  anchor: RefObject<ComponentRef<typeof View> | null>; open: boolean; onClose: () => void;
  /** names it for screen readers */
  label?: string;
  children: ReactNode;
}) {
  const { c } = useTheme();
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [from, setFrom] = useState<Rect | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const { enter, leave, panel, shade } = useLift();
  const want = useRef(open);

  useEffect(() => {
    want.current = open;
    if (open) {
      anchor.current?.measureInWindow((x: number, y: number, w: number, h: number) => {
        if (!want.current) return;
        // measured again when it was still on its way out: it comes back from where it is
        setFrom({ x, y, w, h });
        if (size) enter({ x, y, w, h });
      });
      return;
    }
    if (!from) return;
    const gone = () => { if (!want.current) { setFrom(null); setSize(null); } };
    leave(gone);
    // only on open and close
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  /** where a pane of this size stands: over or under its control, on its middle, inside the screen's edges */
  function spot(w: number, h: number) {
    const at = from!;
    const up = at.y + at.h / 2 > window.height / 2;
    return {
      x: Math.min(Math.max(at.x + at.w / 2 - w / 2, EDGE), window.width - EDGE - w),
      y: up ? Math.max(insets.top + EDGE, at.y - GAP - h) : at.y + at.h + GAP,
    };
  }

  const measured = (w: number, h: number) => {
    if (!size && want.current && from) enter(from, { ...spot(w, h), w, h });
    setSize((s) => (s && s.w === w && s.h === h ? s : { w, h }));
  };

  const place = from && size ? spot(size.w, size.h) : { x: 0, y: 0 };
  if (!from) return null;
  return (
    <Modal transparent visible animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: c.backdrop }, shade]} />
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('Close')} />
      <Animated.View
        accessibilityViewIsModal accessibilityLabel={label}
        onLayout={(e) => measured(e.nativeEvent.layout.width, e.nativeEvent.layout.height)}
        style={[styles.panel, { top: place.y, [SCREEN_LEFT]: place.x, maxWidth: window.width - EDGE * 2 }, panel]}
      >
        <PopupPanel radius={radii.pill}>
          {children}
        </PopupPanel>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  panel: { position: 'absolute' },
});
