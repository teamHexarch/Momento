import GlassEverywhere from '@/components/shell/GlassEverywhere';
import type { Viewport } from 'next';
import SharedHead from '@/legacy/SharedHead';
import { pageViewport } from '@/lib/metadata';

// Same order as the original page: the page's styles, then the shared glass + touch sheets
import '@/styles/settings.css';
import '@/styles/fonts.css';   // the site's own web fonts (Newsreader, Switzer, and Shantell Sans on the prints)
import '@/styles/glass.css';
import '@/styles/touch.css';
import '@/styles/nav-extra.css';   // the header menu's Reviews link
import '@/styles/design.css';   // design language 2.0 (Shore & Moonlight): loads last, re-points the tokens
import '@/styles/liquid.css';

export const viewport: Viewport = pageViewport;

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    // data-theme / data-theme-pref are set by the boot script before React hydrates
    <html lang="en" data-page="settings" suppressHydrationWarning>
      <head>
        <SharedHead
          variant="inner"
          momentoStore
          i18nAlways
        />
      </head>
      <body>{children}<GlassEverywhere /></body>
    </html>
  );
}