import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Keyboard, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { Text } from '@/ui/Text';
import { CODE_LENGTH, normaliseCode, parseScan } from './code';

/** Seven boxes for the code (3 – 4, like K7Q-48DM), over one hidden text field. Used by Scan and by Home */
export function CodeBoxes({ value, onChange, onDone, autoFocus }: {
  value: string; onChange: (v: string) => void; onDone: (v: string) => void;
  /** ready to type in as it appears, with the keyboard up */
  autoFocus?: boolean;
}) {
  const { c } = useTheme();
  const { t } = useI18n();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!autoFocus) return;
    // Android brings no keyboard to a pop-up whose window isn't the one in front yet, and doesn't say so: ask again
    // until it is up (not for ever: with a real keyboard it never is)
    let tries = 0;
    const timer = setInterval(() => {
      if (Keyboard.isVisible() || ++tries > 5) { clearInterval(timer); return; }
      input.current?.blur();
      input.current?.focus();
    }, 280);
    return () => clearInterval(timer);
  }, [autoFocus]);
  const chars = value.split('');
  return (
    <Pressable onPress={() => input.current?.focus()} style={styles.all} accessibilityLabel={t('Album code')} accessibilityHint={t('Codes are 7 letters and numbers, like K7Q-48DM.')}>
      <View style={styles.boxes}>
        {Array.from({ length: CODE_LENGTH }, (_, i) => {
          const cur = focused && (i === chars.length || (i === CODE_LENGTH - 1 && chars.length === CODE_LENGTH));
          return [
            i === 3 && <Text key="dash" variant="title" tone="ink3">–</Text>,
            <View key={i} style={[styles.box, { borderColor: cur ? c.focus : chars[i] ? c.ink : c.rule, backgroundColor: c.input }]}>
              <Text style={[styles.boxChar, { color: c.ink }]}>{chars[i] ?? ''}</Text>
            </View>,
          ];
        })}
      </View>
      <TextInput
        ref={input}
        value={value}
        onChangeText={(v) => {
          // A pasted link works too
          const hit = parseScan(v);
          const next = hit ? hit.code.slice(0, CODE_LENGTH) : normaliseCode(v).slice(0, CODE_LENGTH);
          onChange(next);
          if (next.length === CODE_LENGTH && normaliseCode(v).length >= CODE_LENGTH) input.current?.blur();
        }}
        onSubmitEditing={() => onDone(value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        returnKeyType="go"
        submitBehavior="submit"
        maxLength={64}
        style={styles.hidden}
        accessibilityLabel={t('Album code')}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  all: { alignSelf: 'stretch' },
  // a code reads left to right in every language; the boxes share the width, so they fit a narrow phone or a card
  boxes: { direction: 'ltr', flexDirection: 'row', alignItems: 'center', gap: 6, justifyContent: 'center' },
  box: { flex: 1, maxWidth: 40, height: 52, borderRadius: 10, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  boxChar: { fontFamily: fonts.bodySemibold, fontSize: 22 },
  // Laid over the boxes, nearly invisible: Android only gives focus to a field you can touch
  hidden: { ...StyleSheet.absoluteFill, opacity: 0.02, color: 'transparent' },
});
