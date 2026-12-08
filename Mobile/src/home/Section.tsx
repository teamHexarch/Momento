import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, space } from '@/theme/tokens';
import { GlassSurface } from '@/ui/glass';
import { Text } from '@/ui/Text';
import { GrowLine, RiseIn } from './scroll';

/** The "Features" and "FAQ" dividers: a glass label and a copper rule that draws itself */
export function Divider({ label }: { label: string }) {
  const { c } = useTheme();
  const fade = c.scheme === 'dark' ? 'rgba(255,178,122,0.1)' : 'rgba(154,96,61,0.1)';
  return (
    <RiseIn style={styles.divider}>
      <GlassSurface style={styles.label}>
        <Text accessibilityRole="header" style={styles.word}>{label}</Text>
      </GlassSurface>
      <View style={styles.rule}><GrowLine gradient={`linear-gradient(to right, ${c.link}, ${fade})`} /></View>
    </RiseIn>
  );
}

const styles = StyleSheet.create({
  divider: { flexDirection: 'row', alignItems: 'center', gap: 22, marginBottom: 6 },
  label: { paddingHorizontal: space[6], height: 47, justifyContent: 'center' },
  word: { fontFamily: fonts.bodySemibold, fontSize: 18, lineHeight: 24, letterSpacing: -0.45 },
  rule: { flex: 1 },
});
