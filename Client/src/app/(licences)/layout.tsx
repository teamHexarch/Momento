import GlassEverywhere from '@/components/shell/GlassEverywhere';
import type { Viewport } from 'next';
import PlainHead from '@/legacy/PlainHead';
import { pageViewport } from '@/lib/metadata';

import '@/styles/terms.css';
import '@/styles/licences.css';
import '@/styles/fonts.css';
import '@/styles/design.css';   // design language 2.0 (Shore & Moonlight): loads last, re-points the tokens
import '@/styles/liquid.css';

export const viewport: Viewport = pageViewport;

export default function LicencesLayout({ children }: { children: React.ReactNode }) {
  return (
    // data-theme is set by the theme script before React hydrates
    <html lang="en" suppressHydrationWarning>
      <head>
        <PlainHead translates />
      </head>
      <body>{children}<GlassEverywhere /></body>
    </html>
  );
}