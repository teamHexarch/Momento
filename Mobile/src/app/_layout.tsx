import { useEffect, useState } from 'react';
import { I18nManager, View } from 'react-native';
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider as NavigationTheme, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { store } from '@/store';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import { I18nProvider, takeResume } from '@/i18n';
import { AccountProvider } from '@/auth/AccountProvider';
import { FeedbackProvider } from '@/ui/Feedback';
import { PickerHost } from '@/ui/DatePicker';
import { appRoot } from '@/ui/glass/Liquid';
import { Page } from '@/ui/Backdrop';
import { UnreadProvider } from '@/notify/UnreadProvider';
import { useNotificationTaps } from '@/notify/taps';
import { NearbyWatch } from '@/settings/NearbyWatch';
import { resumeSteps } from '@/settings/sections';
import { UploadProvider } from '@/upload/UploadProvider';

/** A screen that fails while drawing shows a way out instead of closing the app (see ErrorScreen) */
export { ErrorScreen as ErrorBoundary } from '@/ui/ErrorScreen';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  // Preferences (theme, language) load before the first screen, so it opens in the right colours and words
  const [ready, setReady] = useState(false);
  useEffect(() => { store.load().finally(() => setReady(true)); }, []);
  if (!ready) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <I18nProvider>
            <FeedbackProvider>
              <AccountProvider>
                <UnreadProvider>
                  <UploadProvider>
                    {/* what a pop-up's liquid glass looks through */}
                    <View ref={appRoot} collapsable={false} style={{ flex: 1 }}>
                      <Navigator />
                    </View>
                    <NearbyWatch />
                    <PickerHost />
                  </UploadProvider>
                </UnreadProvider>
              </AccountProvider>
            </FeedbackProvider>
          </I18nProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function Navigator() {
  const { c } = useTheme();
  // a tap on one of the app's notifications on the phone opens what it's about
  useNotificationTaps();
  useEffect(() => {
    // Switching to or from Arabic or Urdu restarts the app to turn the layout round: open Settings again, as every
    // other language change leaves them there (Audit #1, Issue 5). The splash stays up until it's open.
    const resume = takeResume();
    if (!resume) { SplashScreen.hideAsync().catch(() => {}); return; }
    const frame = requestAnimationFrame(() => {
      // a Settings page opens over the Settings tab, so Back goes there (Audit #2 Issue 19)
      try { resumeSteps(resume).forEach((to, i) => (i ? router.push(to as Href) : router.navigate(to as Href))); } catch { /* not a screen any more: stay on Home */ }
      setTimeout(() => SplashScreen.hideAsync().catch(() => {}), 120);
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  const base = c.scheme === 'dark' ? DarkTheme : DefaultTheme;
  return (
    <NavigationTheme value={{ ...base, colors: { ...base.colors, background: c.ground, card: c.ground, text: c.ink } }}>
      <StatusBar style={c.scheme === 'dark' ? 'light' : 'dark'} />
      {/* every screen stands on its own opaque ground, so two never show through each other as they slide. A new
          screen comes in from the side you read towards: the left in Arabic and Urdu (Audit #2 Issue 23) */}
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.ground }, animation: I18nManager.isRTL ? 'slide_from_left' : 'slide_from_right' }}
        screenLayout={({ route, children }) => (route.name === 'photo/[id]' || route.name === 'how-it-works' ? children : <Page>{children}</Page>)}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="login" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="signup" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        {/* see-through, with no animation of its own: the photo zooms out of its grid tile and back (Audit #2, Issue 12) */}
        <Stack.Screen name="photo/[id]" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
        {/* a pop-up over whatever screen opened it, which shows through, darkened */}
        <Stack.Screen name="how-it-works" options={{ presentation: 'transparentModal', animation: 'fade', contentStyle: { backgroundColor: 'transparent' } }} />
      </Stack>
    </NavigationTheme>
  );
}
