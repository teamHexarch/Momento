import GlassEverywhere from '@/components/shell/GlassEverywhere';
import type { Viewport } from 'next';
import SharedHead from '@/legacy/SharedHead';
import { pageViewport } from '@/lib/metadata';

// The Support page's styles (this page is built from its parts), then the shared glass + touch sheets
import '@/styles/support.css';
import '@/styles/fonts.css';   // the site's own web fonts (Newsreader, Switzer, and Shantell Sans on the prints)
import '@/styles/glass.css';
import '@/styles/touch.css';
import '@/styles/nav-extra.css';   // the header menu's Reviews link
// The Reviews page's own parts (after the shared sheets)
import '@/styles/reviews.css';
import '@/styles/design.css';   // design language 2.0 (Shore & Moonlight): loads last, re-points the tokens
import '@/styles/liquid.css';

export const viewport: Viewport = pageViewport;

export default function ReviewsLayout({ children }: { children: React.ReactNode }) {
  return (
    // data-theme / data-theme-pref are set by the boot script before React hydrates
    <html lang="en" data-page="reviews" suppressHydrationWarning>
      <head>
        <SharedHead
          variant="inner"
          momentoStore
        />
      </head>
      <body>{children}<GlassEverywhere /></body>
    </html>
  );
}