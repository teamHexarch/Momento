import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

/**
 * Round a scrolling list that fades at its edges. Android's lists do it themselves (fadingEdgeLength); SoftEdges.ios.tsx does it for them.
 * A box of its own all the same: what is laid over the list (an album's gliding photos) is placed from the list's top, not the page's
 */
export function SoftEdges({ style = { flex: 1 }, children }: { start: number; end: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return <View style={style}>{children}</View>;
}

/** The same for a row that scrolls sideways */
export function SoftSides({ children }: { by: number; children: ReactNode }) {
  return <>{children}</>;
}
