import type { Viewport } from 'next';
import PlainHead from '@/legacy/PlainHead';
import { pageViewport } from '@/lib/metadata';

import '@/styles/privacy.css';
import '@/styles/fonts.css';
import '@/styles/design.css';   // design language 2.0 (Shore & Moonlight): loads last, re-points the tokens

export const viewport: Viewport = pageViewport;

export default function PrivacyLayout({ children }: { children: React.ReactNode }) {
  return (
    // data-theme is set by the theme script before React hydrates
    <html lang="en" suppressHydrationWarning>
      <head>
        <PlainHead translates />
      </head>
      <body>{children}</body>
    </html>
  );
}