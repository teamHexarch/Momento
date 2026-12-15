import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { useI18n } from '@/i18n';
import { space } from '@/theme/tokens';
import { Screen } from '@/ui/Layout';
import { Text } from '@/ui/Text';
import { CreateForm } from './CreateForm';

/** The first tab, signed in: making a new event or album, right where the app opens */
export function CreateTab() {
  const { t } = useI18n();
  return (
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <View style={styles.head}>
          <Text variant="display">{t('Create')}</Text>
          <Text tone="ink2">{t('Start an event or an album in a few taps.')}</Text>
        </View>
        <CreateForm />
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  head: { gap: space[1] },
});
