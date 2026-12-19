import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useIsFocused } from 'expo-router';
import { AlbumArt, MapArt } from '@/home/StepArt';
import { useI18n } from '@/i18n';
import { store } from '@/store';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Card } from '@/ui/Layout';
import { Text } from '@/ui/Text';
import { CreateForm } from './CreateForm';
import { DRAFT_KEY, readDraft, type Draft } from './draft';

type Kind = Draft['kind'];

/**
 * Create for someone who isn't logged in, a page of its own: first what you can make, as two large pictures, then the
 * form, with the three steps to a shared album above it. The account is only asked for at the second step. Opened on
 * one kind (`start`), or with something already filled in, it goes straight to the form.
 */
export function GuestCreate({ start }: { start?: Kind }) {
  const { t } = useI18n();
  const focused = useIsFocused();
  const [picked, setPicked] = useState<Kind | null>(() => start ?? readDraft(store.get(DRAFT_KEY), Date.now())?.kind ?? null);

  if (picked) {
    return (
      <>
        <Steps at={0} />
        <Text variant="title" accessibilityRole="header">{t('Tell us about it')}</Text>
        <CreateForm start={picked} />
      </>
    );
  }
  return (
    <>
      <View style={styles.head}>
        <Text variant="display" accessibilityRole="header">{t('Start something worth keeping')}</Text>
        <Text tone="ink2">{t('One shared album for everyone’s photos. No account needed until the last step.')}</Text>
      </View>
      <Choice art={<MapArt live={focused} />} title={t('Event')} detail={t('Live, with a venue and times')} onPress={() => setPicked('event')} />
      <Choice art={<AlbumArt live={focused} />} title={t('Album')} detail={t('Photos from any day')} onPress={() => setPicked('album')} />
      <Steps />
      <Button kind="plain" title={t('Already have an account? Log in')} onPress={() => router.push('/login')} />
    </>
  );
}

/** One of the two things to make: its drawing over its name */
function Choice({ art, title, detail, onPress }: { art: React.ReactNode; title: string; detail: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Card onPress={onPress} accessibilityLabel={`${title}. ${detail}`} style={styles.choice}>
      {art}
      <View style={styles.words}>
        <View style={styles.grow}>
          <Text variant="title2">{title}</Text>
          <Text variant="small" tone="ink2">{detail}</Text>
        </View>
        <Icon name="forward" size={20} color={c.ink2} />
      </View>
    </Card>
  );
}

/** Fill it in, log in or sign up, share the code; `at` is the step you're on */
function Steps({ at }: { at?: number }) {
  const { c } = useTheme();
  const { t } = useI18n();
  return (
    <View style={styles.steps}>
      {[t('Fill it in'), t('Log in or sign up'), t('Share the code')].map((label, i) => (
        <View key={label} style={styles.step} accessible accessibilityState={{ selected: at === i }} accessibilityLabel={`${t('Step %1 of %2', i + 1, 3)}. ${label}`}>
          <View style={[styles.no, { backgroundColor: at === i ? c.ink : c.track }]}>
            <Text style={[styles.noText, { color: at === i ? c.paper : c.ink2 }]}>{i + 1}</Text>
          </View>
          <Text variant="caption" tone={at === i ? 'ink' : 'ink3'} style={styles.label}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { gap: space[2] },
  choice: { padding: space[3], gap: space[3] },
  words: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[2], paddingBottom: space[1] },
  grow: { flex: 1 },
  steps: { flexDirection: 'row', gap: space[2], paddingVertical: space[1] },
  step: { flex: 1, alignItems: 'center', gap: 6 },
  no: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  noText: { fontFamily: fonts.bodySemibold, fontSize: 13, lineHeight: 16 },
  label: { textAlign: 'center' },
});
