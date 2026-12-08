import { StyleSheet } from 'react-native';
import { useI18n } from '@/i18n';
import { space } from '@/theme/tokens';
import { Accordion } from '@/ui/Accordion';
import { Card } from '@/ui/Layout';

/** The website home page's questions, on Help and support (Home keeps to the point) */
export function Faq() {
  const { t } = useI18n();
  const items = [
    { key: 'account', title: t('Do guests need an account?'), body: t('Just a quick one: name, email and date of birth. Guests scan the QR code or type the seven-character code and start sharing in about a minute.') },
    { key: 'owner', title: t('Who owns the photos?'), body: t('The host does. Photos are kept safe in Momento’s private cloud, and everyone in the album can download them all as a .zip in one click, to keep on a phone, computer or their own cloud.') },
    { key: 'venue', title: t('What if the host turns on the venue check?'), body: t('Then guests can join only while they’re near the venue. Anyone too far away sees how far, and Momento can let them know once they’re close enough. Most events leave it off, so anyone with the code can join.') },
    { key: 'raw', title: t('Does it work with real cameras?'), body: t('Yes. Sony ARW, Canon CR3, iPhone HEIC and ProRAW files all upload; camera RAW files are kept as full-size, high-quality JPEGs.') },
    { key: 'data', title: t('Will it use up my mobile data?'), body: t('Photos upload at full quality, so use Wi-Fi for big batches if your data is limited.') },
  ];
  return (
    <Card style={styles.panel}>
      <Accordion variant="rows" items={items} />
    </Card>
  );
}

const styles = StyleSheet.create({ panel: { paddingHorizontal: space[2], paddingVertical: space[2] } });
