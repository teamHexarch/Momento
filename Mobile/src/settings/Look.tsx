import { useRef, type ComponentRef } from 'react';
import { I18nManager, useWindowDimensions, View } from 'react-native';
import { LANGS, useI18n } from '@/i18n';
import { useTheme, type ThemeChoice } from '@/theme/ThemeProvider';
import { margin, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { useFeedback } from '@/ui/Feedback';
import { Row, Section, SwitchRow } from '@/ui/Layout';
import { Menu } from '@/ui/Menu';
import { Segmented } from '@/ui/Segmented';

/** Light, Dark or System, on a card of its own under the Settings tab's list: the options say it all */
export function Appearance() {
  const { t } = useI18n();
  const { choice, setChoice } = useTheme();
  const row = useRef<ComponentRef<typeof View>>(null);
  const options = [
    { value: 'light' as const, label: t('Light'), icon: 'sun' as const },
    { value: 'dark' as const, label: t('Dark'), icon: 'moon' as const },
    { value: 'system' as const, label: t('System'), icon: 'phone' as const },
  ];
  return (
    <Section>
      {/* the card has a little room of its own above and below */}
      <View style={{ paddingHorizontal: space[3], paddingVertical: space[2] }}>
        <View ref={row} collapsable={false}>
          <Segmented<ThemeChoice> label={t('Light or Dark')} options={options} value={choice}
            onChange={(v) => {
              const at = options.findIndex((o) => o.value === v);
              const along = (at + 0.5) / options.length;
              // the new colours spread from the middle of the option chosen
              row.current?.measureInWindow((x, y, w, h) => setChoice(v, { x: x + w * (I18nManager.isRTL ? 1 - along : along), y: y + h / 2 }));
            }} />
        </View>
      </View>
    </Section>
  );
}

export function Motion() {
  const { t } = useI18n();
  const { still, stillByPhone, setStill } = useTheme();
  const { toast } = useFeedback();
  return (
    <Section title={t('Motion')}>
      <SwitchRow title={t('Reduce Motion')} value={still} disabled={stillByPhone}
        detail={stillByPhone ? t('On because your phone asks for less motion') : t('Stops the animations across the app')}
        onChange={(v) => { setStill(v); toast(t('Reduce Motion'), v ? t('On') : t('Off')); }} />
    </Section>
  );
}

export function Language() {
  const { t, lang, setLang } = useI18n();
  const { width } = useWindowDimensions();
  const name = LANGS.find((l) => l.code === lang)?.name ?? 'English';
  return (
    <Section title={t('Language')}>
      <Row title={t('Language')} detail={t('Every page, menu and message, in the language you choose.')}>
        <Menu label={t('Language')} width={width - margin(width) * 2} align="center" style={{ marginTop: space[2] }}
          // each language in its own words, with the English name under it for anyone who can't read it
          items={LANGS.map((l) => ({ label: l.name, detail: l.code === 'en' ? undefined : l.en, selected: l.code === lang, onPress: () => setLang(l.code, '/settings/accessibility') }))}
          trigger={(open) => <Button kind="glass" icon="globe" title={name} accessibilityLabel={`${t('Language')}: ${name}`} onPress={open} />} />
      </Row>
    </Section>
  );
}
