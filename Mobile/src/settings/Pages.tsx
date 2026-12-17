import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { api } from '@/api';
import { useAccount } from '@/auth/AccountProvider';
import { useI18n } from '@/i18n';
import { Row, Section } from '@/ui/Layout';
import { type IconName } from '@/ui/Icon';
import { Accounts } from './Accounts';
import { Details } from './Details';
import { Devices } from './Devices';
import { Leave } from './Leave';
import { Appearance, Language, Motion } from './Look';
import { Emails, Notifications } from './Notifications';
import { Rise } from './parts';
import { PermissionList, usePermissions } from './Permissions';
import { SECTIONS, type SettingsSection } from './sections';
import { Storage } from './Storage';
import { go } from '@/ui/bubble';

/**
 * Settings in a few pages of their own (Audit #2 Issue 19), rather than one long list: the Settings tab lists them
 * (SettingsIndex), and src/app/settings/[section].tsx shows one.
 */

/** Each page's name, icon and what's in it, as the Settings tab lists them */
export function useSectionInfo(): Record<SettingsSection, { title: string; icon: IconName; detail: string }> {
  const { t } = useI18n();
  const { user } = useAccount();
  return {
    account: { title: t('Account Details'), icon: 'profile',
      detail: user === undefined ? '…' : user ? [user.name, user.email].filter(Boolean).join(' · ') : t('Not logged in') },
    permissions: { title: t('Permissions'), icon: 'bell', detail: t('Camera, location, notifications and emails') },
    accessibility: { title: t('Accessibility'), icon: 'eye', detail: t('Light or dark, motion and language') },
    storage: { title: t('Storage'), icon: 'download', detail: t('The space Momento uses on this phone') },
    help: { title: t('Help'), icon: 'help', detail: t('Support, about, reviews, terms and privacy') },
  };
}

/** The Settings tab: one row a page */
export function SettingsIndex() {
  const info = useSectionInfo();
  return (
    <Section>
      {SECTIONS.map((s) => (
        <Row key={s} icon={info[s].icon} title={info[s].title} detail={info[s].detail}
          onPress={(e) => go({ pathname: '/settings/[section]', params: { section: s } }, e)} />
      ))}
    </Section>
  );
}

/** One page's groups */
export function SectionBody({ section }: { section: SettingsSection }) {
  switch (section) {
    case 'account': return <AccountPage />;
    case 'permissions': return <PermissionsPage />;
    case 'accessibility': return <AccessibilityPage />;
    case 'storage': return <Rise i={0}><Storage /></Rise>;
    case 'help': return <HelpPage />;
  }
}

/** Your details, where you're logged in, then switching account, logging out and deleting the account */
function AccountPage() {
  const { user, setUser } = useAccount();
  const [devicesRound, setDevicesRound] = useState(0);
  // choices may have changed on the website since: ask again each time the page is opened
  useFocusEffect(useCallback(() => {
    api.auth.me().then((r) => setUser(r.user ?? null)).catch(() => {});
  }, [setUser]));
  return (
    <>
      <Rise i={0}><Details onPasswordChanged={() => setDevicesRound((n) => n + 1)} /></Rise>
      {user && <Rise i={1}><Accounts /></Rise>}
      {user && <Rise i={1}><Devices round={devicesRound} /></Rise>}
      {user && <Rise i={2}><Leave /></Rise>}
    </>
  );
}

/** What the phone lets Momento use, then what Momento tells you about, on the phone and by email */
function PermissionsPage() {
  const { user, setUser } = useAccount();
  const perms = usePermissions();
  useFocusEffect(useCallback(() => {
    api.auth.me().then((r) => setUser(r.user ?? null)).catch(() => {});
  }, [setUser]));
  return (
    <>
      <Rise i={0}><PermissionList perms={perms} /></Rise>
      <Rise i={1}><Notifications perms={perms} /></Rise>
      {user && <Rise i={2}><Emails /></Rise>}
    </>
  );
}

function AccessibilityPage() {
  return (
    <>
      <Rise i={0}><Appearance /></Rise>
      <Rise i={1}><Motion /></Rise>
      <Rise i={2}><Language /></Rise>
    </>
  );
}

function HelpPage() {
  const { t } = useI18n();
  return (
    <Rise i={0}>
      <Section>
        <Row icon="comment" title={t('Help and Support')} onPress={(e) => go('/support', e)} />
        <Row icon="info" title={t('About')} onPress={(e) => go('/about', e)} />
        <Row icon="star" title={t('Reviews')} onPress={(e) => go('/reviews', e)} />
        <Row icon="flag" title={t('Terms')} onPress={(e) => go('/terms', e)} />
        <Row icon="lock" title={t('Privacy Policy')} onPress={(e) => go('/privacy', e)} />
      </Section>
    </Rise>
  );
}
