import { KeyboardAvoidingView, Platform } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useI18n } from '@/i18n';
import { useAccount } from '@/auth/AccountProvider';
import { CreateForm } from '@/create/CreateForm';
import { GuestCreate } from '@/create/GuestCreate';
import { Screen, TopBar } from '@/ui/Layout';
import { RequireLogin } from '@/ui/RequireLogin';

export default function CreateRoute() {
  return <RequireLogin guests><Create /></RequireLogin>;
}

/** New event or album, opened from elsewhere (Albums' New, How it works): the Create tab's form with a back button */
function Create() {
  const { t } = useI18n();
  const { user } = useAccount();
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  const start = kind === 'album' || kind === 'event' ? kind : undefined;
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <TopBar title={t('Create')} onBack={() => router.back()} />
      <Screen>{user ? <CreateForm start={start} /> : <GuestCreate start={start} />}</Screen>
    </KeyboardAvoidingView>
  );
}
