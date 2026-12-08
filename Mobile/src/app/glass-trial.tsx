import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '@/i18n';
import { useTheme, type ThemeChoice } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Accordion } from '@/ui/Accordion';
import { Button, IconButton, type ButtonKind } from '@/ui/Button';
import { useFeedback } from '@/ui/Feedback';
import { GlassSurface } from '@/ui/glass';
import { Card, Empty, Field, Loading, Pill, Row, Screen, Section, SwitchRow, TopBar } from '@/ui/Layout';
import { Menu } from '@/ui/Menu';
import { Segmented } from '@/ui/Segmented';
import { Slider } from '@/ui/Slider';
import { SlideToConfirm } from '@/ui/SlideToConfirm';
import { Switch } from '@/ui/Switch';
import { Text } from '@/ui/Text';

/** Temporary: every control of the glass kit on one page (momento://glass-trial). Remove once checked */
export default function GlassTrial() {
  const { t } = useI18n();
  const { c, choice, setChoice, toggle, still, stillByPhone, setStill } = useTheme();
  const { toast, fail, confirm, ask, choose } = useFeedback();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<'all' | 'hosting' | 'saved'>('all');
  const [on, setOn] = useState(true);
  const [km, setKm] = useState(5);
  const [name, setName] = useState('');
  const [saved, setSaved] = useState(false);
  const kinds: [ButtonKind, string][] = [['primary', t('Primary')], ['glass', t('Clear')], ['tinted', t('Tinted')], ['danger', t('Delete')], ['dangerGlass', t('Remove')], ['plain', t('Link')]];

  return (
    <View style={{ flex: 1 }}>
      <TopBar
        title={t('Glass trial')} onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        right={
          <Menu
            label={t('Menu')}
            trigger={(open) => <IconButton name="menu" label={t('Menu')} badge={3} onPress={open} />}
            items={[
              { icon: 'bell', label: t('Notifications'), badge: 3, onPress: () => toast(t('Notifications')) },
              { icon: c.scheme === 'dark' ? 'sun' : 'moon', label: c.scheme === 'dark' ? t('Light') : t('Dark'), onPress: toggle, keepOpen: true },
              'separator',
              { icon: 'trash', label: t('Delete'), danger: true, onPress: () => confirm({ title: t('Delete this?'), body: t('This can’t be undone.'), ok: t('Delete'), danger: true }) },
            ]}
          />
        }
      />
      <Screen style={{ paddingBottom: insets.bottom + space[12] }}>
        <Text variant="hero">{t('Moments, kept.')}</Text>
        <Segmented<ThemeChoice>
          label={t('Theme')} value={choice} onChange={setChoice}
          options={[{ value: 'light', label: t('Light'), icon: 'sun' }, { value: 'dark', label: t('Dark'), icon: 'moon' }, { value: 'system', label: t('System'), icon: 'phone' }]}
        />
        <Segmented
          label={t('Albums')} value={tab} onChange={setTab}
          options={[{ value: 'all', label: t('All'), count: 12 }, { value: 'hosting', label: t('Hosting') }, { value: 'saved', label: t('Bookmarked') }]}
        />

        {kinds.map(([kind, label]) => (
          <View key={kind} style={{ flexDirection: 'row', gap: space[3] }}>
            <Button kind={kind} title={label} onPress={() => {}} style={{ flex: 1 }} />
            <Button kind={kind} title={label} big icon="camera" onPress={() => {}} style={{ flex: 1 }} />
          </View>
        ))}
        <View style={{ flexDirection: 'row', gap: space[3], alignItems: 'center' }}>
          <Button small title={t('Small')} onPress={() => {}} />
          <Button title={t('Busy')} busy onPress={() => {}} />
          <Button kind="glass" title={t('Disabled')} disabled onPress={() => {}} />
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {(['camera', 'share', 'bell'] as const).map((icon) => <IconButton key={icon} name={icon} label={icon} onPress={() => {}} />)}
          <IconButton name="bookmark" label={t('Bookmark')} active={saved} onPress={() => setSaved(!saved)} />
          <IconButton name="more" label={t('More')} color="#fff" onPress={() => {}} />
        </View>

        <Section title={t('Notifications')} note={t('Event alerts are saved on this device.')}>
          <SwitchRow title={t('Public events near me')} detail={t('Tells me when I’m inside a public event’s zone.')} value={on} onChange={setOn} />
          <SwitchRow title={t('Reduce motion')} value={still} disabled={stillByPhone} onChange={setStill} />
          <Row icon="camera" title={t('Camera')} detail={t('Not asked yet')} right={<Button kind="glass" title={t('Allow')} onPress={() => {}} />} />
          <Row icon="info" title={t('About us')} onPress={() => {}} />
        </Section>

        <Card style={{ gap: space[4] }}>
          <Switch label={t('Games')} value={on} onChange={setOn} />
          <Text variant="heading">{t('%1 km', km)}</Text>
          <Slider label={t('Distance')} value={km} min={1} max={50} valueText={t('%1 km', km)} onChange={setKm} />
          <Field label={t('Name')} placeholder={t('Rooftop Birthday')} value={name} onChangeText={setName} error={name.length > 12 ? t('Up to 12 characters.') : null} ok={name.length > 2 ? t('Saved') : null} />
          <Field label={t('Your message')} multiline placeholder={t('Tell us what happened.')} />
          <View style={{ flexDirection: 'row', gap: space[2] }}>
            <Pill text={t('Live now')} dot={c.cherry} />
            <Pill text={t('Host')} />
          </View>
        </Card>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[3] }}>
          <Button kind="glass" title={t('Toast')} onPress={() => toast(t('Photo removed'), t('It’s in Recently deleted'), { action: { label: t('Undo'), onPress: () => toast(t('Restored')) } })} />
          <Button kind="glass" title={t('Error')} onPress={() => fail(new Error(t('Something went wrong')))} />
          <Button kind="glass" title={t('Confirm')} onPress={() => confirm({ title: t('Log out?'), ok: t('Log out') })} />
          <Button kind="glass" title={t('Delete')} onPress={async () => { if (await confirm({ title: t('Delete this album?'), body: t('This can’t be undone.'), ok: t('Delete'), danger: true })) toast(t('Deleted')); }} />
          <Button kind="glass" title={t('Ask')} onPress={() => ask({ title: t('Album name'), placeholder: t('Name'), ok: t('Save') })} />
          <Button kind="glass" title={t('Choose')} onPress={() => choose({ title: t('Add photos'), choices: [{ value: 'a', label: t('From gallery'), primary: true }, { value: 'b', label: t('Take a photo') }, { value: 'c', label: t('Remove'), danger: true }] })} />
        </View>
        <SlideToConfirm label={t('Slide to delete')} resetAfter={1500} onConfirm={() => new Promise((done) => setTimeout(done, 900))} />

        <Accordion
          items={[
            { key: 'app', title: t('Do guests need an app?'), body: t('No. They scan the code and add their photos.') },
            { key: 'full', title: t('Are photos kept at full quality?'), body: t('Yes. Momento keeps your photos as the camera took them.') },
          ]}
        />
        <GlassSurface variant="menu" style={{ padding: space[5], borderRadius: 22 }}>
          <Text tone="ink2">{t('Thick glass, for words')}</Text>
        </GlassSurface>
        <Empty icon="albums" title={t('Your albums will live here')} detail={t('Join an album with its code or QR code.')}>
          <Button title={t('Join with a code')} onPress={() => {}} />
          <Button kind="glass" title={t('Create an album')} onPress={() => {}} />
        </Empty>
        <Loading />
      </Screen>
    </View>
  );
}
