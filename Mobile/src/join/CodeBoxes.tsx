import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { Text } from '@/ui/Text';
import { CODE_LENGTH, normaliseCode, typedCode } from './code';
import { CodeTile } from './CodeTile';

/**
 * Seven boxes for the code (3 – 4, like K7Q-48DM), over one hidden text field. Used by Scan; Home has them as big glass
 * `tiles`, which keep the keyboard up once the code is whole, so a wrong letter can be put right
 */
export function CodeBoxes({ value, onChange, onDone, tiles, checking = false }: {
  value: string; onChange: (v: string) => void; onDone: (v: string) => void; tiles?: boolean;
  /** tiles only: the code is being looked up */
  checking?: boolean;
}) {
  const { c } = useTheme();
  const { t } = useI18n();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  const chars = value.split('');
  return (
    <Pressable onPress={() => input.current?.focus()} style={styles.all} accessibilityLabel={t('Album code')} accessibilityHint={t('Codes are 7 letters and numbers, like K7Q-48DM.')}>
      <View style={[styles.boxes, tiles && styles.tiles]}>
        {Array.from({ length: CODE_LENGTH }, (_, i) => {
          const cur = focused && (i === chars.length || (i === CODE_LENGTH - 1 && chars.length === CODE_LENGTH));
          return [
            i === 3 && <Text key="dash" variant="title" tone="ink3">–</Text>,
            tiles ? <CodeTile key={i} at={i} char={chars[i]} next={cur && !checking && chars.length < CODE_LENGTH} checking={checking} /> : <View key={i} style={[styles.box, { borderColor: cur ? c.focus : chars[i] ? c.ink : c.rule, backgroundColor: c.input }]}>
              <Text style={[styles.boxChar, { color: c.ink }]}>{chars[i] ?? ''}</Text>
            </View>,
          ];
        })}
      </View>
      <TextInput
        ref={input}
        value={value}
        onChangeText={(v) => {
          const next = typedCode(v, value);
          onChange(next);
          if (!tiles && next.length === CODE_LENGTH && normaliseCode(v).length >= CODE_LENGTH) input.current?.blur();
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
  tiles: { justifyContent: 'flex-start' },
  box: { flex: 1, maxWidth: 40, height: 52, borderRadius: 10, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  boxChar: { fontFamily: fonts.bodySemibold, fontSize: 22 },
  // Laid over the boxes, nearly invisible: Android only gives focus to a field you can touch
  hidden: { ...StyleSheet.absoluteFill, opacity: 0.02, color: 'transparent' },
});
