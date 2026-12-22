import { useCallback, useEffect, useRef } from 'react';
import { I18nManager } from 'react-native';
import { scrollTo, useAnimatedRef, useFrameCallback, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useCompetingGestures, usePanGesture } from 'react-native-gesture-handler';
import type Animated from 'react-native-reanimated';
import { GRID } from '@/ui/photoGrid';
import { tick } from '@/ui/haptics';
import { photoAt, pull, reached, swept, type Grid, type Line } from './sweep';

/** a hold begins a drag a little before a press would count as long (500), so the two never both act */
const HOLD = 400;

/**
 * Selecting by dragging over the photos. Hold one and, without lifting, drag: everything on the way is selected, and
 * let go again as the finger comes back. While selecting, a drag sideways does the same at once (up and down still
 * scrolls), and one that begins on a selected photo takes them away. Near the list's top or foot the list scrolls on.
 * The finger is followed on the UI thread; only a change of photo comes to React.
 */
export function useSweep({ enabled, selecting, ids, selected, lines, tile, width, top, tall, full, foot, scrolled, onStart, onChange }: {
  enabled: boolean; selecting: boolean;
  /** the photos in the order shown, and the rows they're in */
  ids: readonly string[]; lines: readonly Line[]; selected: ReadonlySet<string>;
  tile: number; width: number;
  /** where the first row starts in the list; how tall the list is, and all that's in it; and how much of its foot the bar takes */
  top: number; tall: number; full: number; foot: number;
  scrolled: SharedValue<number> | undefined;
  onStart: () => void; onChange: (selected: Set<string>) => void;
}) {
  const list = useAnimatedRef<Animated.FlatList>();
  const fallback = useSharedValue(0);
  const offset = scrolled ?? fallback;
  const grid = useSharedValue<Grid>({ lines: [], tile: 1, gap: GRID.gap, pad: GRID.pad, width: 0, rtl: false });
  /** which of the two gestures is selecting: 1 the hold, 2 the sideways drag; 0 neither */
  const going = useSharedValue(0);
  const over = useSharedValue(-1);
  const down = useSharedValue({ x: 0, y: 0 });
  const finger = useSharedValue({ x: 0, y: 0 });
  const at = useSharedValue(0);
  useEffect(() => {
    grid.value = { lines, tile, gap: GRID.gap, pad: GRID.pad, width, rtl: I18nManager.isRTL };
    // photos that arrive meanwhile move the others: what's under the finger is looked up again
    over.value = -1;
  }, [grid, over, lines, tile, width]);

  const now = useRef({ ids, selected, onStart, onChange });
  now.current = { ids, selected, onStart, onChange };
  /** the photo it began on, what was selected before, and whether this adds or takes away */
  const sweep = useRef<{ id: string; before: ReadonlySet<string>; add: boolean; to: string } | null>(null);
  const reach = useCallback((i: number) => {
    const s = sweep.current;
    const all = now.current.ids;
    const id = all[i];
    if (!s || id === undefined) return;
    const from = all.indexOf(s.id);
    if (from < 0) return;
    if (id !== s.to) tick();
    s.to = id;
    now.current.onChange(swept(s.before, all, from, i, s.add));
  }, []);

  const follow = () => {
    'worklet';
    const i = reached(grid.value, finger.value.x, finger.value.y + at.value - top);
    if (i < 0 || i === over.value) return;
    over.value = i;
    scheduleOnRN(reach, i);
  };
  const frame = useFrameCallback((info) => {
    if (!going.value) return;
    const by = pull(finger.value.y, down.value.y, tall, foot) * (Math.min(info.timeSincePreviousFrame ?? 0, 50) / 1000);
    const to = Math.min(Math.max(at.value + by, 0), Math.max(full - tall, 0));
    if (by !== 0 && to !== at.value) {
      at.value = to;
      scrollTo(list, 0, to, false);
    }
    follow();
  }, false);

  const begin = useCallback((i: number) => {
    const id = now.current.ids[i];
    if (id === undefined) return;
    const before = now.current.selected;
    sweep.current = { id, before, add: !before.has(id), to: id };
    frame.setActive(true);
    now.current.onStart();
    reach(i);
  }, [frame, reach]);
  const end = useCallback(() => { sweep.current = null; frame.setActive(false); }, [frame]);

  const touched = (e: { allTouches: { x: number; y: number }[]; numberOfTouches: number }) => {
    'worklet';
    const p = e.allTouches[0];
    if (p && e.numberOfTouches === 1) down.value = { x: p.x, y: p.y };
  };
  const start = (which: number) => {
    'worklet';
    if (going.value) return;
    const i = photoAt(grid.value, down.value.x, down.value.y + offset.value - top);
    if (i < 0) return;
    going.value = which;
    at.value = offset.value;
    finger.value = down.value;
    over.value = i;
    scheduleOnRN(begin, i);
  };
  const move = (which: number, x: number, y: number) => {
    'worklet';
    if (going.value !== which) return;
    finger.value = { x, y };
    follow();
  };
  const stop = (which: number) => {
    'worklet';
    if (going.value !== which) return;
    going.value = 0;
    scheduleOnRN(end);
  };

  const hold = usePanGesture({
    enabled, maxPointers: 1, activateAfterLongPress: HOLD,
    onTouchesDown: (e) => { 'worklet'; touched(e); },
    onActivate: () => { 'worklet'; start(1); },
    onUpdate: (e) => { 'worklet'; move(1, e.x, e.y); },
    onFinalize: () => { 'worklet'; stop(1); },
  });
  const across = usePanGesture({
    enabled: enabled && selecting, maxPointers: 1, activeOffsetX: [-12, 12], failOffsetY: [-10, 10],
    onTouchesDown: (e) => { 'worklet'; touched(e); },
    onActivate: () => { 'worklet'; start(2); },
    onUpdate: (e) => { 'worklet'; move(2, e.x, e.y); },
    onFinalize: () => { 'worklet'; stop(2); },
  });

  return { list, gesture: useCompetingGestures(hold, across), sweeping: useCallback(() => sweep.current !== null, []) };
}
