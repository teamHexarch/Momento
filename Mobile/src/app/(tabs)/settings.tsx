import { useCallback } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { api } from '@/api';
import { useAccount } from '@/auth/AccountProvider';
import { useI18n } from '@/i18n';
import { space } from '@/theme/tokens';
import { Screen } from '@/ui/Layout';
import { Text } from '@/ui/Text';
import { SettingsIndex } from '@/settings/Pages';
import { Rise } from '@/settings/parts';

/**
 * The website's Settings page, with its account window and the app's old Profile screen merged in. Its groups each
 * have a page of their own (Audit #2 Issue 19): this lists them, src/app/settings/[section].tsx shows one.
 */
export default function SettingsTab() {
  const { t } = useI18n();
  const { setUser } = useAccount();

  // the account row shows the name and email: they may have changed on the website since
  useFocusEffect(useCallback(() => {
    api.auth.me().then((r) => setUser(r.user ?? null)).catch(() => {});
  }, [setUser]));

  return (
    <Screen style={{ gap: space[8] }}>
      <View style={{ gap: space[3] }}>
        <Text variant="display" accessibilityRole="header">{t('Settings')}</Text>
        <Text variant="lede">{t('Everything saves by itself as you change it.')}</Text>
      </View>
      <Rise i={0}><SettingsIndex /></Rise>
    </Screen>
  );
}
