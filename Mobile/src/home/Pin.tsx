import Svg, { Circle, Path } from 'react-native-svg';
import { shore } from '@/theme/tokens';

/** The map pin of the site's drawings; its point is 7/8 of the way down */
export function Pin({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" fill={shore.ink} stroke="#fff" strokeWidth={1.6} />
      <Circle cx={12} cy={10} r={2.4} fill="#fff" />
    </Svg>
  );
}
