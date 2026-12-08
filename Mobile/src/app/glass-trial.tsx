import { View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, size, space } from '@/theme/tokens';
import { GlassSurface, glassInk, type GlassSurfaceProps, type GlassVariant } from '@/ui/glass';
import { Icon, type IconName } from '@/ui/Icon';
import { Screen, TopBar } from '@/ui/Layout';
import { Text } from '@/ui/Text';

/** Temporary: the speed trial for the glass (momento://glass-trial). Remove once the glass kit is checked */
export default function GlassTrial() {
  const { t } = useI18n();
  const { c, toggle } = useTheme();
  const insets = useSafeAreaInsets();
  const kinds: [GlassVariant, string][] = [['primary', t('Primary')], ['clear', t('Clear')], ['tinted', t('Tinted')], ['danger', t('Delete')]];
  const icons: IconName[] = ['camera', 'share', 'bookmark', 'menu', 'bell'];

  return (
    <View style={{ flex: 1 }}>
      <TopBar title={t('Glass trial')} onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      <Screen style={{ paddingBottom: insets.bottom + space[12] }}>
        <Text variant="hero">{t('Moments, kept.')}</Text>
        <Text variant="lede">{t('Every photo from your event, in one shared album.')}</Text>
        <Button variant="primary" label={c.scheme === 'dark' ? t('Light') : t('Dark')} onPress={toggle} />
        {kinds.map(([v, label]) => (
          <View key={v} style={{ flexDirection: 'row', gap: space[3] }}>
            <Button variant={v} label={label} onPress={() => {}} style={{ flex: 1 }} />
            <Button variant={v} label={label} onPress={() => {}} style={{ flex: 1, height: size.btnLg }} />
          </View>
        ))}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {icons.map((icon) => (
            <GlassSurface key={icon} onPress={() => {}} accessibilityLabel={icon} style={{ width: size.btnLg, height: size.btnLg, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={icon} size={22} />
            </GlassSurface>
          ))}
        </View>
        <GlassSurface variant="card" style={{ padding: space[6], gap: space[3] }}>
          <Text variant="title2">{t('Your albums will live here')}</Text>
          <Text tone="ink2">{t('Join an album with its code or QR code.')}</Text>
          <Button variant="primary" label={t('Join with a code')} onPress={() => {}} />
          <Button label={t('Create an album')} onPress={() => {}} />
        </GlassSurface>
        <GlassSurface variant="bar" style={{ flexDirection: 'row', padding: space[1], gap: space[1], height: size.btnLg }}>
          {[t('Home'), t('Albums'), t('Settings')].map((label) => (
            <GlassSurface key={label} shadow={false} iris={0} onPress={() => {}} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <Text variant="button">{label}</Text>
            </GlassSurface>
          ))}
        </GlassSurface>
        <GlassSurface variant="menu" radius={radius.menu} style={{ padding: space[5], gap: space[2] }}>
          <Text variant="heading">{t('Menu')}</Text>
          <Text tone="ink2">{t('Thick glass, for words')}</Text>
        </GlassSurface>
        <Button label={t('Disabled')} disabled onPress={() => {}} />
        <View style={{ height: space[24] * 4 }} />
        <Button variant="primary" label={t('The end')} onPress={() => {}} />
      </Screen>
    </View>
  );
}

function Button({ label, variant = 'clear', style, ...rest }: GlassSurfaceProps & { label: string }) {
  const { c } = useTheme();
  return (
    <GlassSurface
      {...rest} variant={variant} accessibilityLabel={label}
      style={[{ height: size.btn, paddingHorizontal: space[5], alignItems: 'center', justifyContent: 'center' }, style]}
    >
      <Text variant="button" style={{ color: glassInk(variant, c) }} numberOfLines={1}>{label}</Text>
    </GlassSurface>
  );
}
