import { useMemo } from 'react';
import Svg, { Path, Rect } from 'react-native-svg';
import QRCode from 'qrcode';

/** A QR code drawn as one SVG path (for the album's invite link) */
export function QrCode({ value, size = 220, color = '#14332E', background = '#FBFAF3' }: { value: string; size?: number; color?: string; background?: string }) {
  const { d, count } = useMemo(() => {
    const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
    const n = qr.modules.size;
    let path = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.modules.get(x, y)) path += `M${x} ${y}h1v1h-1z`;
    return { d: path, count: n };
  }, [value]);
  const quiet = 2;
  return (
    <Svg width={size} height={size} viewBox={`${-quiet} ${-quiet} ${count + quiet * 2} ${count + quiet * 2}`} accessibilityLabel="QR code">
      <Rect x={-quiet} y={-quiet} width={count + quiet * 2} height={count + quiet * 2} fill={background} />
      <Path d={d} fill={color} />
    </Svg>
  );
}
