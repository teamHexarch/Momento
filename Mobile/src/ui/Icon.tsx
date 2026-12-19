import { I18nManager } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import { MIRRORED_ICONS } from './direction';

/**
 * Line icons on a 24-point grid, drawn with a round 1.8 stroke like the sketch's pen. Kept here (not an icon
 * font) so the app needs no extra native code and every icon matches.
 */
const P: Record<string, (string | { c: [number, number, number] } | { r: [number, number, number, number, number] })[]> = {
  profile: [{ c: [12, 8.5, 3.6] }, 'M4.8 20c1.3-3.6 4-5.4 7.2-5.4s5.9 1.8 7.2 5.4'],
  events: [{ r: [3.5, 5, 17, 15.5, 3] }, 'M3.5 9.5h17M8 3v4M16 3v4', 'M8 13.5h2M14 13.5h2M8 17h2'],
  scan: ['M4 8.5V6a2 2 0 0 1 2-2h2.5M15.5 4H18a2 2 0 0 1 2 2v2.5M20 15.5V18a2 2 0 0 1-2 2h-2.5M8.5 20H6a2 2 0 0 1-2-2v-2.5', 'M4 12h16'],
  albums: [{ r: [3.5, 6.5, 13.5, 13.5, 2.5] }, 'M7 3.5h11a2.5 2.5 0 0 1 2.5 2.5v11', 'M3.5 16.5l3.8-3.8 3.2 3.2 2-2 2.5 2.5'],
  settings: [{ c: [12, 12, 3] }, 'M12 2.8v2.4M12 18.8v2.4M21.2 12h-2.4M5.2 12H2.8M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7M18.5 18.5l-1.7-1.7M7.2 7.2L5.5 5.5'],
  menu: ['M4 7h16M4 12h16M4 17h16'],
  close: ['M6 6l12 12M18 6L6 18'],
  back: ['M15 5l-7 7 7 7'],
  forward: ['M9 5l7 7-7 7'],
  down: ['M5 9l7 7 7-7'],
  plus: ['M12 5v14M5 12h14'],
  search: [{ c: [11, 11, 6.5] }, 'M20 20l-4.2-4.2'],
  upload: ['M12 15V4M7.5 8.5L12 4l4.5 4.5', 'M4.5 15v3a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-3'],
  download: ['M12 4v11M7.5 10.5L12 15l4.5-4.5', 'M4.5 15v3a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-3'],
  camera: ['M4 8.5a2 2 0 0 1 2-2h2l1.5-2h5l1.5 2h2a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z', { c: [12, 12.5, 3.3] }],
  image: [{ r: [3.5, 4.5, 17, 15, 2.5] }, { c: [9, 9.5, 1.6] }, 'M3.5 16.5l4.5-4.5 4 4 2.5-2.5 6 6'],
  share: ['M12 3.5v11M8 7.5l4-4 4 4', 'M7 11H6a2 2 0 0 0-2 2v5.5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V13a2 2 0 0 0-2-2h-1'],
  trash: ['M4.5 6.5h15M9.5 6.5V4.5h5v2', 'M6.5 6.5l1 13h9l1-13', 'M10.3 10.5v5.5M13.7 10.5v5.5'],
  bookmark: ['M6.5 4.5h11v15.5L12 16l-5.5 4z'],
  comment: ['M4.5 6.5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2V15a2 2 0 0 1-2 2H10l-4.5 3.5V17h0a2 2 0 0 1-1-1.7z'],
  smile: [{ c: [12, 12, 8.5] }, 'M8.5 14c.9 1.4 2.1 2.1 3.5 2.1s2.6-.7 3.5-2.1', 'M9 9.5h.01M15 9.5h.01'],
  flag: ['M5.5 21V4.5', 'M5.5 4.5h11l-2 4 2 4h-11'],
  check: ['M5 12.5l4.5 4.5L19 7.5'],
  more: ['M5.5 12h.01M12 12h.01M18.5 12h.01'],
  sun: [{ c: [12, 12, 4] }, 'M12 2.5v2M12 19.5v2M21.5 12h-2M4.5 12h-2M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4M18.7 18.7l-1.4-1.4M6.7 6.7L5.3 5.3'],
  moon: ['M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z'],
  info: [{ c: [12, 12, 8.5] }, 'M12 11v5.5M12 7.8h.01'],
  logout: ['M10 4.5H6.5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2H10', 'M14.5 8l4 4-4 4M18.5 12H9.5'],
  report: [{ c: [12, 12, 8.5] }, 'M12 7.5v5.5M12 16.3h.01'],
  qr: [{ r: [4, 4, 6, 6, 1] }, { r: [14, 4, 6, 6, 1] }, { r: [4, 14, 6, 6, 1] }, 'M14 14h2.5v2.5M20 14v.01M14 20h.01M17 17.5V20h3v-3'],
  location: ['M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z', { c: [12, 10, 2.3] }],
  bell: ['M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z', 'M10 20.5a2.2 2.2 0 0 0 4 0'],
  eyeOff: ['M3.5 3.5l17 17', 'M10 5.2A9.6 9.6 0 0 1 12 5c5 0 8.5 4.5 9.5 7a12 12 0 0 1-2.6 3.6M6.3 6.6C4.4 8 3.1 10 2.5 12c1 2.5 4.5 7 9.5 7 1.7 0 3.2-.5 4.5-1.2', 'M9.9 9.9a3 3 0 0 0 4.2 4.2'],
  eye: ['M2.5 12C3.5 9.5 7 5 12 5s8.5 4.5 9.5 7c-1 2.5-4.5 7-9.5 7s-8.5-4.5-9.5-7z', { c: [12, 12, 3] }],
  refresh: ['M19.5 8.5A8 8 0 0 0 5 7.5M4.5 15.5A8 8 0 0 0 19 16.5', 'M19.5 4v4.5H15M4.5 20v-4.5H9'],
  lock: [{ r: [5, 10.5, 14, 10, 2] }, 'M8 10.5V8a4 4 0 0 1 8 0v2.5'],
  users: [{ c: [9, 8.5, 3.2] }, 'M3 19.5c1-3 3.3-4.6 6-4.6s5 1.6 6 4.6', 'M16 5.5a3 3 0 0 1 0 6M18 15.2c1.4.6 2.4 2 3 4.3'],
  game: [{ r: [3, 7, 18, 11, 5] }, 'M7.5 12.5h3M9 11v3', 'M15.5 11.5h.01M17.5 13.5h.01'],
  star: ['M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z'],
  copy: [{ r: [8.5, 8.5, 11, 11, 2] }, 'M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5'],
  mail: [{ r: [3.5, 5.5, 17, 13, 2] }, 'M4 7l8 6 8-6'],
  key: [{ c: [8, 15, 3.8] }, 'M10.8 12.2L19 4M16 7l2.5 2.5M14 9l2 2'],
  phone: [{ r: [6.5, 2.5, 11, 19, 2.5] }, 'M11 18h2'],
  globe: [{ c: [12, 12, 8.5] }, 'M3.5 12h17M12 3.5c2.4 2.6 3.5 5.4 3.5 8.5s-1.1 5.9-3.5 8.5c-2.4-2.6-3.5-5.4-3.5-8.5S9.6 6.1 12 3.5z'],
  zap: ['M13 3L5 13.5h6l-1 7.5 8-10.5h-6z'],
  // the website's navigation icons (GlassNav.tsx)
  home: ['M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4v-5H9v5H5a1 1 0 0 1-1-1z'],
  stack: ['M4 7h12v12H4zM8 7V4h12v12h-4'],
  social: ['M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm-6 8a6 6 0 0 1 12 0M16 5.2a3 3 0 0 1 0 5.6M17 13.4a6 6 0 0 1 4 5.6'],
  sliders: ['M4 7h10M18 7h2M4 17h2M10 17h10M14 4.5v5M6 14.5v5'],
  help: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zm-2.5-11.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.7M12 17h.01'],
  enter: ['M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l4-4-4-4M14 12H4'],
  userPlus: ['M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zm-7 9a7 7 0 0 1 14 0M19 8v6M16 11h6'],
  radar: [{ c: [12, 12, 8.5] }, { c: [12, 12, 4.5] }, 'M12 12l5.5-5.5', { c: [12, 12, 0.6] }],
  compare: ['M8.5 7L4 12l4.5 5M15.5 7l4.5 5-4.5 5'],
};

export type IconName = keyof typeof P;

/** Right to left, the arrows turn round to point the way you read (back points right); see direction.ts */
const MIRROR = I18nManager.isRTL ? { transform: [{ scaleX: -1 }] } : undefined;

export function Icon({ name, size = 24, color, strokeWidth = 1.8 }: { name: IconName; size?: number; color?: string; strokeWidth?: number }) {
  const { c } = useTheme();
  const ink = color ?? c.ink;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={ink} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round"
      style={MIRRORED_ICONS.has(name) ? MIRROR : undefined}>
      {P[name].map((d, i) => {
        if (typeof d === 'string') return <Path key={i} d={d} />;
        if ('c' in d) return <Circle key={i} cx={d.c[0]} cy={d.c[1]} r={d.c[2]} />;
        return <Rect key={i} x={d.r[0]} y={d.r[1]} width={d.r[2]} height={d.r[3]} rx={d.r[4]} />;
      })}
    </Svg>
  );
}

/** The header's logo mark: the Θ of "Θ MOMENTO" in the sketch (an album with its horizon line) */
export function LogoMark({ size = 28, color }: { size?: number; color?: string }) {
  const { c } = useTheme();
  const ink = color ?? c.ink;
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28" fill="none" stroke={ink} strokeWidth={2.2} strokeLinecap="round">
      <Circle cx={14} cy={14} r={11} />
      <Path d="M7 14h14" />
    </Svg>
  );
}

/** The website's album glyph (SvgSprite.tsx #glyph-album): a bound album with a picture on it */
export function AlbumGlyph({ size = 24, color }: { size?: number; color?: string }) {
  const { c } = useTheme();
  const ink = color ?? c.ink;
  return (
    <Svg width={size} height={size} viewBox="165.5 161.5 700 700" fill={ink} stroke={ink} strokeLinejoin="round" strokeLinecap="round">
      {[328, 432, 536, 640].map((y) => <Rect key={y} x={197} y={y} width={130} height={40} rx={20} fill="none" strokeWidth={22} />)}
      <Rect x={262} y={232} width={560} height={559} rx={88} fill="none" strokeWidth={44} />
      <Path d="M428 331h230L543 468z" strokeWidth={20} />
      <Circle cx={542} cy={524} r={27} stroke="none" />
      <Path d="M361 691l96-134 85 59 85-59 99 134z" strokeWidth={20} />
    </Svg>
  );
}
