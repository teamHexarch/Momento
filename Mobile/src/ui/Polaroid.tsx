import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

/**
 * A photo as the website's home page shows them (Client/src/styles/home.css, .qr-card): a print with even paper
 * borders and a deeper strip at the bottom, laid down a little crooked, with a soft shadow under it.
 * `tilt` in degrees; `seed` picks one of a few tilts, so a list of prints doesn't lean all the same way.
 */
export function Polaroid({ size, seed, tilt, children, style }: {
  /** the photo's width and height, in points */
  size: number; seed?: string; tilt?: number; children: ReactNode; style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  const night = c.scheme === 'dark';
  const edge = Math.max(4, Math.round(size * 0.06));
  const lean = tilt ?? leanOf(seed ?? '');
  return (
    <View
      style={[
        {
          padding: edge, paddingBottom: edge * 3, borderRadius: 4,
          // the paper: the website's 170° wash from #FFFEFB to #FAF8F3, a touch dimmer at night so it doesn't glare
          backgroundImage: night ? 'linear-gradient(170deg, #ECEAE4, #DEDBD3)' : 'linear-gradient(170deg, #FFFEFB, #FAF8F3)',
          boxShadow: night
            ? '0px 1px 2px rgba(0,0,0,0.4), 0px 10px 18px -8px rgba(0,0,0,0.55)'
            : 'inset 0px 1px 0px #FFFFFF, 0px 1px 2px rgba(20,51,46,0.12), 0px 6px 14px -6px rgba(20,51,46,0.18), 0px 18px 30px -16px rgba(69,91,86,0.34)',
          transform: [{ rotate: `${lean}deg` }],
        },
        style,
      ]}
    >
      <View style={[styles.photo, { width: size, height: size, backgroundColor: night ? '#3A4A4E' : '#E4ECE8' }]}>{children}</View>
    </View>
  );
}

const LEANS = [-2.5, 1.8, -1.2, 2.6, -2, 1.1];
/** The same album always leans the same way */
export function leanOf(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return LEANS[Math.abs(h) % LEANS.length];
}

const styles = StyleSheet.create({
  photo: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center', borderRadius: 1.5 },
});
