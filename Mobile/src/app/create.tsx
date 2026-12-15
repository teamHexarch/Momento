import { KeyboardAvoidingView, Platform } from 'react-native';
import { router } from 'expo-router';
import { useI18n } from '@/i18n';
import { CreateForm } from '@/create/CreateForm';
import { Screen, TopBar } from '@/ui/Layout';
import { RequireLogin } from '@/ui/RequireLogin';

export default function CreateRoute() {
  return <RequireLogin><Create /></RequireLogin>;
}

/** New event or album, opened from elsewhere (Albums' New, How it works): the Create tab's form with a back button */
function Create() {
  const { t } = useI18n();
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <TopBar title={t('Create')} onBack={() => router.back()} />
      <Screen><CreateForm /></Screen>
    </KeyboardAvoidingView>
  );
}
