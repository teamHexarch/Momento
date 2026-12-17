import { KeyboardAvoidingView, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { space } from '@/theme/tokens';
import { Screen, TopBar } from '@/ui/Layout';
import { SectionBody, useSectionInfo } from '@/settings/Pages';
import { isSection } from '@/settings/sections';

/** One page of Settings (Account Details, Permissions, Accessibility, Storage, Help), opened from the Settings tab */
export default function SettingsPage() {
  const { section } = useLocalSearchParams<{ section: string }>();
  const info = useSectionInfo();
  if (!isSection(section)) return <Redirect href="/settings" />;
  return (
    <View style={{ flex: 1 }}>
      <TopBar title={info[section].title} onBack={() => (router.canGoBack() ? router.back() : router.navigate('/settings'))} />
      {/* the account page has forms: the keyboard pushes them up */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <Screen style={{ gap: space[12] }}>
          <SectionBody section={section} />
        </Screen>
      </KeyboardAvoidingView>
    </View>
  );
}
