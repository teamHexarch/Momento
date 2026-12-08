import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { margin, space } from '@/theme/tokens';
import { useI18n } from '@/i18n';
import { Accordion } from '@/ui/Accordion';
import { Card } from '@/ui/Layout';
import { Text } from '@/ui/Text';
import { Divider } from './Section';
import { GrowLine, RiseIn } from './scroll';

export function Faq() {
  const { t } = useI18n();
  const { width, height } = useWindowDimensions();
  const items = [
    { key: 'account', title: t('Do guests need an account?'), body: t('Just a quick one: name, email and date of birth. Guests scan the QR code or type the seven-character code and start sharing in about a minute.') },
    { key: 'owner', title: t('Who owns the photos?'), body: t('The host does. Photos are kept safe in Momento’s private cloud, and everyone in the album can download them all as a .zip in one click, to keep on a phone, computer or their own cloud.') },
    { key: 'venue', title: t('What if the host turns on the venue check?'), body: t('Then guests can join only while they’re near the venue. Anyone too far away sees how far, and Momento can let them know once they’re close enough. Most events leave it off, so anyone with the code can join.') },
    { key: 'raw', title: t('Does it work with real cameras?'), body: t('Yes. Sony ARW, Canon CR3, iPhone HEIC and ProRAW files all upload; camera RAW files are kept as full-size, high-quality JPEGs.') },
    { key: 'data', title: t('Will it use up my mobile data?'), body: t('Photos upload at full quality, so use Wi-Fi for big batches if your data is limited.') },
  ];
  return (
    <View style={[styles.section, { paddingTop: height * 0.09, paddingHorizontal: margin(width) }]}>
      <Divider label={t('FAQ')} />
      <RiseIn>
        <Card style={styles.panel}>
          <View style={styles.head}>
            <Text variant="title" accessibilityRole="header">{t('Questions')}</Text>
            <GrowLine style={styles.grow} />
          </View>
          <Accordion variant="rows" items={items} />
        </Card>
      </RiseIn>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 26 },
  panel: { paddingHorizontal: space[2], paddingTop: space[8], paddingBottom: space[3] },
  head: { paddingHorizontal: space[5], marginBottom: space[3] },
  grow: { marginTop: 22 },
});
