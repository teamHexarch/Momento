import { useEffect, useRef, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { useLift } from './useLift';

/**
 * A pop-up in its own window with the soft lift both ways: mount it to open. Back, a tap on the dark, and `close`
 * (given to the children) play the way out, then `onClose` unmounts it. `full` fills the screen, on black.
 */
export function LiftModal({ onClose, full, children }: { onClose: () => void; full?: boolean; children: (close: () => void) => ReactNode }) {
  const { c } = useTheme();
  const { t } = useI18n();
  const { enter, leave, panel, shade } = useLift();
  const leaving = useRef(false);
  useEffect(() => { enter(); }, [enter]);
  const close = () => {
    if (leaving.current) return;
    leaving.current = true;
    leave(onClose);
  };
  return (
    <Modal transparent visible animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: full ? '#000000' : c.backdrop }, shade]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel={t('Close')} />
      </Animated.View>
      <Animated.View pointerEvents="box-none" style={[full ? styles.full : styles.centre, panel]}>{children(close)}</Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  full: { flex: 1 },
  centre: { flex: 1, justifyContent: 'center', padding: space[5] },
});
