import { useCallback, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { api } from '@/api';
import { useAccount } from '@/auth/AccountProvider';
import { useI18n } from '@/i18n';
import { space } from '@/theme/tokens';
import { Row, Screen, Section } from '@/ui/Layout';
import { Text } from '@/ui/Text';
import { Accounts } from '@/settings/Accounts';
import { Details } from '@/settings/Details';
import { Devices } from '@/settings/Devices';
import { Leave } from '@/settings/Leave';
import { Appearance, Language, Motion } from '@/settings/Look';
import { Emails, Notifications } from '@/settings/Notifications';
import { Rise } from '@/settings/parts';
import { PermissionList, usePermissions } from '@/settings/Permissions';
import { Storage } from '@/settings/Storage';

/**
 * The website's Settings page, with its account window and the app's old Profile screen merged in. In order (Audit #2,
 * FE#19): your account (details, the accounts on this phone, devices), what you're told, this phone, how it looks,
 * help, and leaving.
 */
export default function SettingsTab() {
  const { t } = useI18n();
  const { user, setUser } = useAccount();
  const perms = usePermissions();
  const [devicesRound, setDevicesRound] = useState(0);
  // the page starts under the header, so the keyboard's height has to be counted from where the page really is
  const page = useRef<ComponentRef<typeof View>>(null);
  const [top, setTop] = useState(0);

  // choices may have changed on the website since: ask again each time the page is opened
  useFocusEffect(useCallback(() => {
    api.auth.me().then((r) => setUser(r.user ?? null)).catch(() => {});
  }, [setUser]));

  return (
    <View ref={page} collapsable={false} style={{ flex: 1 }} onLayout={() => page.current?.measureInWindow((_x: number, y: number) => setTop(y))}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" keyboardVerticalOffset={top}>
        <Screen style={{ gap: space[16] }}>
          <View style={{ gap: space[8] }}>
            <View style={{ gap: space[3] }}>
              <Text variant="display" accessibilityRole="header">{t('Settings')}</Text>
              <Text variant="lede">{t('Everything saves by itself as you change it.')}</Text>
            </View>
            <Rise i={0}><Details onPasswordChanged={() => setDevicesRound((n) => n + 1)} /></Rise>
          </View>
          {user && <Rise i={1}><Accounts /></Rise>}
          {user && <Rise i={1}><Devices round={devicesRound} /></Rise>}
          <Rise i={1}><Notifications perms={perms} /></Rise>
          {user && <Rise i={2}><Emails /></Rise>}
          <Rise i={2}><PermissionList perms={perms} /></Rise>
          <Rise i={3}><Appearance /></Rise>
          <Rise i={4}><Motion /></Rise>
          <Rise i={4}><Language /></Rise>
          <Rise i={5}><Storage /></Rise>
          <Rise i={6}>
            <Section title={t('Help')}>
              <Row icon="comment" title={t('Help and support')} onPress={() => router.push('/support')} />
              <Row icon="info" title={t('About')} onPress={() => router.push('/about')} />
              <Row icon="star" title={t('Reviews')} onPress={() => router.push('/reviews')} />
              <Row icon="flag" title={t('Terms')} onPress={() => router.push('/terms')} />
              <Row icon="lock" title={t('Privacy Policy')} onPress={() => router.push('/privacy')} />
            </Section>
          </Rise>
          {user && <Rise i={6}><Leave /></Rise>}
        </Screen>
      </KeyboardAvoidingView>
    </View>
  );
}
