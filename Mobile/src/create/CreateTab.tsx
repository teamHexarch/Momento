import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { useAccount } from '@/auth/AccountProvider';
import { useI18n } from '@/i18n';
import { space } from '@/theme/tokens';
import { Screen } from '@/ui/Layout';
import { Text } from '@/ui/Text';
import { CreateForm } from './CreateForm';
import { GuestCreate } from './GuestCreate';

/** The Create tab: making a new event or album in a few taps. Logged out, it has a page of its own (GuestCreate) */
export function CreateTab() {
  const { t } = useI18n();
  const { user } = useAccount();
  return (
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        {user ? (
          <>
            <View style={styles.head}>
              <Text variant="display">{t('Create')}</Text>
              <Text tone="ink2">{t('Start an event or an album in a few taps.')}</Text>
            </View>
            <CreateForm />
          </>
        ) : <GuestCreate />}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  head: { gap: space[1] },
});
