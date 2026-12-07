import { Tabs } from 'expo-router';
import { useTheme } from '@/theme/ThemeProvider';
import { AppHeader } from '@/ui/AppHeader';
import { TabBar } from '@/ui/TabBar';

/** Scan and Join (index) is the tab the app opens on */
export const unstable_settings = { anchor: 'index' };

/** The five tabs from the sketch, in its order. The app opens on Scan and Join (index), in the middle */
export default function TabsLayout() {
  const { c } = useTheme();
  return (
    <Tabs
      backBehavior="initialRoute"
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ header: () => <AppHeader />, sceneStyle: { backgroundColor: c.paper } }}
    >
      <Tabs.Screen name="profile" />
      <Tabs.Screen name="events" />
      <Tabs.Screen name="index" />
      <Tabs.Screen name="albums" />
      <Tabs.Screen name="settings" />
    </Tabs>
  );
}
