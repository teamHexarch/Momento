import { useState } from 'react';
import { Easing, View } from 'react-native';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { motion } from '@/theme/tokens';
import { AppHeader } from '@/ui/AppHeader';
import { TabBar } from '@/ui/TabBar';
import { BarSpace, barSpace } from '@/ui/bars';

/** The tab the app opens on (index): your albums when signed in, the welcome when not */
export const unstable_settings = { anchor: 'index' };

/** The dock's five tabs, cross-fading as the website's pages do, under one header that stays put */
export default function TabsLayout() {
  const [home, setHome] = useState(true);
  const insets = useSafeAreaInsets();
  return (
    <BarSpace.Provider value={barSpace(insets)}>
    <View style={{ flex: 1 }}>
      <Tabs
        backBehavior="initialRoute"
        tabBar={(props) => <TabBar {...props} />}
        screenListeners={({ route }) => ({ focus: () => setHome(route.name === 'index') })}
        screenOptions={{
          headerShown: false, sceneStyle: { backgroundColor: 'transparent' },
          animation: 'fade', transitionSpec: { animation: 'timing', config: { duration: motion.navFade, easing: Easing.out(Easing.cubic) } },
        }}
      >
        <Tabs.Screen name="index" />
        <Tabs.Screen name="new" />
        <Tabs.Screen name="albums" />
        <Tabs.Screen name="scan" />
        <Tabs.Screen name="events" />
        <Tabs.Screen name="settings" />
      </Tabs>
      <AppHeader home={home} />
    </View>
    </BarSpace.Provider>
  );
}
