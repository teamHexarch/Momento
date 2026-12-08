import { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeInDown } from 'react-native-reanimated';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, motion, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Message } from '@/ui/Layout';
import { Text } from '@/ui/Text';

/** Each group rises in as the page opens, one after another (the website's .s-group) */
export function Rise({ i, children }: { i: number; children: ReactNode }) {
  const { still } = useTheme();
  const entering = still ? undefined
    : FadeInDown.delay(220 + i * 40).duration(900).easing(Easing.bezier(...motion.ease.out)).withInitialValues({ transform: [{ translateY: 22 }] });
  return <Animated.View entering={entering}>{children}</Animated.View>;
}

/** What a form says back: an error, a success, or just the next thing to do */
export type Note = { text: string; kind?: 'ok' | 'error' } | null;

export function NoteLine({ note }: { note: Note }) {
  if (!note) return null;
  if (note.kind) return <Message kind={note.kind} text={note.text} />;
  return <Text variant="small" tone="ink2" accessibilityLiveRegion="polite">{note.text}</Text>;
}

/** The website's form buttons: the action, then quiet ones such as Cancel */
export function FormActions({ submit, busy, onSubmit, onCancel, children }: {
  submit: string; busy?: boolean; onSubmit: () => void; onCancel?: () => void; children?: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <View style={styles.actions}>
      <Button title={submit} busy={busy} onPress={onSubmit} />
      {children}
      {onCancel && <Button kind="plain" title={t('Cancel')} onPress={onCancel} />}
    </View>
  );
}

export const styles = StyleSheet.create({
  /** the inside of a card, or the form that opens under a line */
  body: { paddingHorizontal: space[4], paddingVertical: space[3], gap: space[3] },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[3] },
  /** as a Row's title and detail */
  title: { fontFamily: fonts.bodySemibold, fontSize: 16, lineHeight: 21, letterSpacing: -0.16 },
  detail: { fontFamily: fonts.body, fontSize: 14.5, lineHeight: 20 },
});
