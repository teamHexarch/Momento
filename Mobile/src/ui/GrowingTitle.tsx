import { useState } from 'react';
import { I18nManager } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useTheme } from '@/theme/ThemeProvider';
import { type } from '@/theme/tokens';
import { usePageScrollY } from './Backdrop';
import { Text } from './Text';
import { titleDrop } from './titleDrop';
import { TITLE, titleGrowth } from './titleGrowth';

/** A window's heading that grows a little as the page under it is scrolled and its details fade away (for TopBar) */
export function GrowingTitle({ text }: { text: string }) {
  const { still } = useTheme();
  const y = usePageScrollY();
  const [widest, setWidest] = useState(0);
  const [room, setRoom] = useState(0);
  // a name too long for two lines at full size is written smaller, over as many as it takes: never cut off
  const [long, setLong] = useState<string | null>(null);
  const drop = titleDrop(long === text ? type.title2.fontSize : TITLE.size, text);
  // only drawn bigger: the header keeps its height, so the list under it isn't laid out again at every step. The drop
  // grows with it, so the letters spread evenly from their own middle and stay level with the buttons
  const grow = useAnimatedStyle(() => {
    const scale = still || !y ? 1 : titleGrowth(y.value, widest, room);
    return { transform: [{ translateY: drop * scale }, { scale }] };
  });
  return (
    <Animated.View style={[{ transformOrigin: I18nManager.isRTL ? 'right center' : 'left center' }, grow]} onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
      <Text variant={long === text ? 'title2' : 'title'} accessibilityRole="header" onTextLayout={(e) => {
        const { lines } = e.nativeEvent;
        if (lines.length > 2) setLong(text);
        setWidest(Math.max(0, ...lines.map((l) => l.width)));
      }}>{text}</Text>
    </Animated.View>
  );
}
