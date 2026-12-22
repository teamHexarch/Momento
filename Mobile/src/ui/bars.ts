import { createContext, useContext } from 'react';
import type { EdgeInsets } from 'react-native-safe-area-context';
import { makeMutable } from 'react-native-reanimated';
import { space } from '@/theme/tokens';

export const HEADER = { button: 48 };
export const DOCK = { item: 50, pad: 5, raise: 20 };

export const dockBottom = (insets: EdgeInsets) => Math.max(insets.bottom + space[2], space[4]);

/** How much of a tab's page the floating header and dock lie over. Scrolling pages pad by this and pass underneath */
export const barSpace = (insets: EdgeInsets) => ({
  top: insets.top + HEADER.button + space[2] * 2,
  bottom: dockBottom(insets) + DOCK.item + DOCK.pad * 2 + DOCK.raise,
});

export const BarSpace = createContext({ top: 0, bottom: 0 });
export const useBarSpace = () => useContext(BarSpace);

/** 1 while the opening (home/Intro) is up, on the page's own water: the header waits for it, and comes in with Home */
export const opening = makeMutable(0);

/** Home says how to scroll back up, for the header's logo */
export const homeTop: { current: (() => void) | null } = { current: null };
