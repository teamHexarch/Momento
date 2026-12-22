import { Text as RNText, type TextProps } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { type } from '@/theme/tokens';

export type Variant = keyof typeof type;
type Tone = 'ink' | 'ink2' | 'ink3' | 'link' | 'danger' | 'tide' | 'beadInk';

export function Text({ variant = 'body', tone = variant === 'lede' ? 'ink3' : 'ink', style, ...rest }: TextProps & { variant?: Variant; tone?: Tone }) {
  const { c } = useTheme();
  // the site's faintly moonlit titles at night (design.css)
  const haze = c.scheme === 'dark' && (variant === 'hero' || variant === 'display')
    ? { textShadowColor: 'rgba(220,235,255,0.25)', textShadowRadius: 20, textShadowOffset: { width: 0, height: 0 } }
    : null;
  // push-out: an iPhone doesn’t leave the last word alone on a line
  return <RNText lineBreakStrategyIOS="push-out" {...rest} style={[type[variant], { color: c[tone] }, haze, style]} />;
}
