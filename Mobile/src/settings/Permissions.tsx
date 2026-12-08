import { useCallback, useState } from 'react';
import { AppState, Linking, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Camera } from 'expo-camera';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { useI18n } from '@/i18n';
import { setUpChannel } from '@/notify/announce';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { useFeedback } from '@/ui/Feedback';
import { Row, Section } from '@/ui/Layout';
import { type IconName } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { styles } from './parts';

type Kind = 'camera' | 'location' | 'notifications';
type Answer = { granted: boolean; canAskAgain: boolean; status: string };

/** What Android lets Momento use, looked at again on coming back from the phone's settings */
export function usePermissions() {
  const [state, setState] = useState<Partial<Record<Kind, Answer>>>({});
  const look = useCallback(async () => {
    const [camera, location, notifications] = await Promise.all([
      Camera.getCameraPermissionsAsync(), Location.getForegroundPermissionsAsync(), Notifications.getPermissionsAsync(),
    ]);
    setState({ camera, location, notifications });
  }, []);
  useFocusEffect(useCallback(() => {
    look().catch(() => {});
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') look().catch(() => {}); });
    return () => sub.remove();
  }, [look]));

  const ask = useCallback(async (kind: Kind) => {
    if (kind === 'notifications') await setUpChannel(); // Android only shows its question once a channel exists
    const res = await (kind === 'camera' ? Camera.requestCameraPermissionsAsync()
      : kind === 'location' ? Location.requestForegroundPermissionsAsync() : Notifications.requestPermissionsAsync());
    await look().catch(() => {});
    return res.granted;
  }, [look]);

  return { state, ask };
}
export type Permissions = ReturnType<typeof usePermissions>;

export function PermissionList({ perms }: { perms: Permissions }) {
  const { c } = useTheme();
  const { t } = useI18n();
  const { toast, fail, confirm } = useFeedback();
  const rows: [Kind, IconName, string, string][] = [
    ['camera', 'camera', t('Camera'), t('Taking photos and scanning QR codes')],
    ['location', 'location', t('Location'), t('Checking you’re at the event, finding events nearby')],
    ['notifications', 'bell', t('Notifications'), t('New photos, join requests and more')],
  ];
  const openSettings = () => { Linking.openSettings().catch(fail); };

  const allow = async (kind: Kind, name: string) => {
    if (perms.state[kind]?.canAskAgain) {
      if (await perms.ask(kind)) toast(t('$1 allowed', name));
      return;
    }
    if (await confirm({ title: t('How to allow it'), body: t('In your phone’s settings for Momento, turn $1 on.', name), ok: t('Open settings') })) openSettings();
  };

  return (
    <View style={{ gap: space[3] }}>
      <Section title={t('Permissions on this device')} note={t('Momento only asks when a feature needs it. To turn one off again, use your phone’s settings.')}>
        {rows.map(([kind, icon, name, what]) => {
          const p = perms.state[kind];
          const words = !p ? t('Checking…') : p.granted ? t('Allowed') : p.status === 'undetermined' ? t('Not asked yet') : p.canAskAgain ? t('Not allowed yet') : t('Blocked');
          const ink = p?.granted ? c.msgOk : p && !p.canAskAgain ? c.msgErr : c.ink2;
          const act = p?.canAskAgain ? t('Allow') : t('How to allow');
          return (
            <Row key={kind} icon={icon} title={name} detail={what}
              right={p && !p.granted ? <Button kind="glass" title={act} accessibilityLabel={`${act}: ${name}`} onPress={() => allow(kind, name)} /> : undefined}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: ink }} />
                <Text style={[styles.title, { fontSize: 14.5, color: ink }]}>{words}</Text>
              </View>
            </Row>
          );
        })}
      </Section>
      <Button kind="glass" title={t('Open phone settings')} onPress={openSettings} />
    </View>
  );
}
