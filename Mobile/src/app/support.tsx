import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import { api } from '@/api';
import { useAccount } from '@/auth/AccountProvider';
import { useI18n } from '@/i18n';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Chip } from '@/ui/Chip';
import { Field, Screen, TopBar } from '@/ui/Layout';
import { Text } from '@/ui/Text';
import { useFeedback } from '@/ui/Feedback';
import { Faq } from '@/support/Faq';

/** The server's topics (Server/src/routes/supportRoutes.js), sent as they are */
const TOPICS = ['Joining an album', 'Uploads', 'Something else'] as const;

/** Help and support (the ☰ menu): common questions, then the website's support form, POST /api/support */
export default function Support() {
  const { t } = useI18n();
  const { user } = useAccount();
  const { toast, fail } = useFeedback();
  const [topic, setTopic] = useState<(typeof TOPICS)[number]>('Something else');
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const send = async () => {
    if (!name.trim() || !email.trim() || message.trim().length < 10) { toast(t('Fill in every box'), t('Tell us a little more, so we can help.'), { danger: true }); return; }
    setBusy(true);
    try {
      // Which app this came from helps the team reproduce it
      const app = `\n\n— Momento app ${Constants.expoConfig?.version ?? ''} (${Platform.OS} ${Platform.Version})`;
      await api.support({ topic, name: name.trim(), email: email.trim(), message: message.trim() + app });
      toast(t('Thanks, we got it'), t('We’ll reply by email.'));
      router.back();
    } catch (e) { fail(e); } finally { setBusy(false); }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <TopBar title={t('Help and support')} onBack={() => router.back()} />
      <Screen>
        <Text variant="title2" accessibilityRole="header">{t('Questions')}</Text>
        <Faq />
        <Text variant="title2" accessibilityRole="header" style={{ marginTop: space[4] }}>{t('Report an issue')}</Text>
        <Text tone="ink2">{t('Something not working, or an idea? Tell us and we’ll reply by email.')}</Text>
        <View style={{ flexDirection: 'row', gap: space[2], flexWrap: 'wrap' }}>
          {TOPICS.map((tp) => (
            <Chip key={tp} label={t(tp)} on={topic === tp} onPress={() => setTopic(tp)} />
          ))}
        </View>
        <Field label={t('Your name')} value={name} onChangeText={setName} autoComplete="name" />
        <Field label={t('Email')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
        <Field label={t('What happened?')} value={message} onChangeText={setMessage} multiline maxLength={4800} style={{ minHeight: 140, textAlignVertical: 'top', paddingTop: 12 }} />
        <Button big title={t('Send')} busy={busy} onPress={send} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
