import { View } from 'react-native';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import { SITE } from '@/api';
import { useI18n } from '@/i18n';
import { space } from '@/theme/tokens';
import { Card, Row, Screen, Section, TopBar } from '@/ui/Layout';
import { Text } from '@/ui/Text';
import { useTheme } from '@/theme/ThemeProvider';

/** About us (the ☰ menu): what Momento is, in the website's words, and where to read more */
export default function About() {
  const { t } = useI18n();
  const { c } = useTheme();
  const steps: [string, string][] = [
    [t('Create the event'), t('Name it, pick the date, and choose where the photos are saved. Add a venue check if only the people there should join.')],
    [t('Put the code out'), t('Momento makes a QR code and a code to type. Print it, show it on a screen, or send the link.')],
    [t('Guests scan and join'), t('One scan, a quick sign-up, and they’re in.')],
    [t('Everyone shares'), t('Guests add photos straight from their phones and cameras.')],
    [t('It all lands in one album'), t('Full quality, kept in Momento’s private cloud. Yours to download, print or relive.')],
  ];
  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      <TopBar title={t('About us')} onBack={() => router.back()} />
      <Screen>
        <Text variant="display">{t('Moments, kept.')}</Text>
        <Text tone="ink2">{t('Every photo from your event, in one shared album.')}</Text>
        <Text variant="title" style={{ marginTop: space[4] }}>{t('How it works')}</Text>
        {steps.map(([title, body], i) => (
          <Card key={title} style={{ gap: space[1] }}>
            <Text variant="label" tone="link">{String(i + 1).padStart(2, '0')}</Text>
            <Text variant="heading">{title}</Text>
            <Text tone="ink2">{body}</Text>
          </Card>
        ))}
        <Section>
          <Row icon="globe" title={t('Momento on the web')} detail="momento.hexarch.org" onPress={() => WebBrowser.openBrowserAsync(SITE)} />
          <Row icon="info" title={t('Terms')} onPress={() => router.push('/terms')} />
          <Row icon="lock" title={t('Privacy Policy')} onPress={() => router.push('/privacy')} />
        </Section>
        <Text variant="caption" tone="ink3" style={{ textAlign: 'center' }}>Momento {Constants.expoConfig?.version} · Hexarch</Text>
      </Screen>
    </View>
  );
}
