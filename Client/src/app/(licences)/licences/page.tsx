import type { Metadata } from 'next';
import LicencesBody from '@/components/licences/LicencesBody';
import LegacyScripts from '@/legacy/LegacyScripts';
import { pageMetadata } from '@/lib/metadata';

export const metadata: Metadata = pageMetadata({
  title: 'Licences | Momento',
  description: 'The fonts, photos and software made by other people that Momento is built with, and their licences.',
  url: 'https://momento.hexarch.org/licences',
});

// No page scripts. LegacyScripts only lets the language file (assets/i18n.js) start once the page is ready.
export default function LicencesRoute() {
  return (
    <>
      <LicencesBody />
      <LegacyScripts scripts={[]} />
    </>
  );
}
