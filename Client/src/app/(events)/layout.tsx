import GlassEverywhere from '@/components/shell/GlassEverywhere';
import type { Viewport } from 'next';
import SharedHead from '@/legacy/SharedHead';
import { pageViewport } from '@/lib/metadata';

// Same order as the original page: the map library's sheet (pinned, bundled here), the page's styles, the shared glass + touch sheets, then the event-albums sheet
import '@/styles/maplibre-gl.css';
import '@/styles/fonts.css';   // the site's own web fonts (Newsreader, Switzer, and Shantell Sans on the prints)
import '@/styles/events.css';
import '@/styles/glass.css';
import '@/styles/touch.css';
import '@/styles/nav-extra.css';   // the header menu's Reviews link
import '@/styles/event-albums.css';
import '@/styles/design.css';   // design language 2.0 (Shore & Moonlight): loads last, re-points the tokens
import '@/styles/liquid.css';

export const viewport: Viewport = pageViewport;

// "Join with a code" (events#join): the code window opens as soon as the page's HTML is there. The page's own scripts load
// one after another once it has started, and the join script is the last of them: on a phone that was 2 to 3 seconds of
// no window. assets/event-albums.js takes the open window over (what was typed is kept). Closed before then (its ✕ or
// Escape), the #join still comes off the address, so it doesn't open again
const JOIN_EARLY = `if (location.hash === "#join" && !new URLSearchParams(location.search).has("join")) document.addEventListener("DOMContentLoaded", function () { var d = document.getElementById("joinModal"); if (d && !d.open && d.showModal) { try { d.showModal(); var b = d.querySelector("#joinOtp input"); if (b) b.focus(); var x = d.querySelector("[data-close]"); if (x) x.addEventListener("click", function () { d.close(); }); d.addEventListener("close", function () { if (location.hash === "#join") history.replaceState(history.state, "", location.pathname + location.search); }, { once: true }); } catch (e) {} } });`;

export default function EventsLayout({ children }: { children: React.ReactNode }) {
  return (
    // data-theme / data-theme-pref are set by the boot script before React hydrates
    <html lang="en" data-page="social" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: JOIN_EARLY }} suppressHydrationWarning />
        <SharedHead
          variant="inner"
        />
      </head>
      <body>{children}<GlassEverywhere /></body>
    </html>
  );
}