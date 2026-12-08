import { useState } from 'react';
import { Easing, View } from 'react-native';
import { Tabs } from 'expo-router';
import { motion } from '@/theme/tokens';
import { AppHeader } from '@/ui/AppHeader';
import { TabBar } from '@/ui/TabBar';

/** Home (index) is the tab the app opens on */
export const unstable_settings = { anchor: 'index' };

/** The dock's five tabs, cross-fading as the website's pages do, under one header that stays put */
export default function TabsLayout() {
  const [home, setHome] = useState(true);
  return (
    <View style={{ flex: 1 }}>
      <AppHeader home={home} />
      <Tabs
        backBehavior="initialRoute"
        tabBar={(props) => <TabBar {...props} />}
        screenListeners={({ route }) => ({ focus: () => setHome(route.name === 'index') })}
        screenOptions={{
          headerShown: false, sceneStyle: { backgroundColor: 'transparent' },
          animation: 'fade', transitionSpec: { animation: 'timing', config: { duration: motion.navFade, easing: Easing.linear } },
        }}
      >
        <Tabs.Screen name="index" />
        <Tabs.Screen name="albums" />
        <Tabs.Screen name="scan" />
        <Tabs.Screen name="events" />
        <Tabs.Screen name="settings" />
      </Tabs>
    </View>
  );
}
