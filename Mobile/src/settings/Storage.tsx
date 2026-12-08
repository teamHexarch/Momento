import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Directory, Paths } from 'expo-file-system';
import { useI18n } from '@/i18n';
import { useUploads } from '@/upload/UploadProvider';
import { Button } from '@/ui/Button';
import { useFeedback } from '@/ui/Feedback';
import { Section } from '@/ui/Layout';
import { Text } from '@/ui/Text';
import { styles } from './parts';

/** The app's cache folder: the pictures it has shown or saved on the way somewhere. Android may empty it by itself */
export function Storage() {
  const { t } = useI18n();
  const { toast } = useFeedback();
  const [bytes, setBytes] = useState<number | null>(null);
  // photos waiting to upload are read from this folder
  const busy = useUploads().items.some((i) => i.state !== 'done' && i.state !== 'skipped');
  const measure = useCallback(() => {
    try { setBytes(new Directory(Paths.cache).size ?? 0); } catch { setBytes(0); }
  }, []);
  useFocusEffect(measure);

  const clear = () => {
    try {
      for (const item of new Directory(Paths.cache).list()) {
        try { item.delete(); } catch { /* in use */ }
      }
    } catch { /* unreadable: measure() shows what is left */ }
    measure();
    toast(t('Space freed up'), t('Your photos, albums, login and choices are untouched.'));
  };

  const used = bytes === null ? t('Checking…')
    : bytes >= 1e9 ? t('%1 GB used by Momento', (bytes / 1e9).toFixed(1))
      : bytes >= 1e6 ? t('%1 MB used by Momento', (bytes / 1e6).toFixed(1))
        : bytes >= 1e3 ? t('%1 KB used by Momento', (bytes / 1e3).toFixed(1))
          : t('%1 bytes used by Momento', bytes);

  return (
    <Section title={t('Space on this device')}>
      <View style={styles.body}>
        <View style={{ gap: 2 }}>
          <Text variant="title2">{used}</Text>
          <Text tone="ink2" style={styles.detail}>{t('Your photos are on Momento’s servers, not here.')}</Text>
        </View>
        <Button kind="glass" title={t('Clear saved pictures')} disabled={!bytes || busy} onPress={clear} />
      </View>
    </Section>
  );
}
