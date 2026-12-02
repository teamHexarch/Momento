# Momento design language

Version 1.0, December 2026. The presentable version for the team is `Momento-Design-Language.pdf` (24 pages)
next to this file; the spacing detail and audit are in `Momento-Spacing-Standard.pdf`. Built on Apple's Human Interface Guidelines (the `apple-design` skill in
`.claude/skills/`); citations look like `liquid-glass.md › Where the material belongs`.

## What Momento is

Momento is an events and albums app. When someone hosts an event, every guest's photos land in one shared
album instead of scattered across group chats. It is:

- **Shared**: one album per event, everyone adds to it, join with a code or a QR scan.
- **Organised**: photos stay together by event, not lost in a thread.
- **Easy to get out**: easy to share, easy to download, easy to reach.
- **Yours to shape**: lots of customisation, and paying is optional. Nobody is pushed through a paywall.
- **Local**: events are tied to a place. Hosts set a radius, people nearby can find and join what is
  happening around them.

## The idea: water and light

Momento collects reflections of a moment. The visual world is **clear water seen from straight above**:
you look through it to the floor, and the light coming down through the surface draws a moving net of
caustics on the sand. It is calm, it moves on its own, and it never sits still the same way twice, like an
event while it is happening.

Two lights, one place:

| | Light appearance: **Dusk** | Dark appearance: **Moonwater** |
|---|---|---|
| The water | Gold shallows over sand, falling away to rose-mauve depths | Dark teal shallows, falling away to black-navy |
| The light | A low sunset, a soft coral glow broken up by the ripples | The moon, a cool soft glow and silver glints on the ripples |
| Caustics | Warm gold | Silver blue |

The sun and moon are never drawn as a disc. Seen from above you only see their reflection: a soft glow plus
the ripple faces that tilt toward the light catching it, so it shimmers and breaks up the way a real
reflection does.

The shallows sit under the left side of the screen, where pages put their headline and text, so ink stays
readable. The deep water and the glare sit on the right, behind the photos. The background is the content
layer: it is what the glass controls float over and pick their colour from (`liquid-glass.md › The two layers`).

Code: `Client/src/components/effects/water.js` (one WebGL shader shared by every page).

## Principles

1. **Photos are the hero.** Everything else defers: chrome is glass, text is plain, colour is spent once.
   (`branding.md › Ensure branding always defers to content`)
2. **One tap to belong.** Joining, adding and downloading are always the most obvious thing on screen.
3. **Glass is for controls, never content.** Bars, tabs, menus and sheets are Liquid Glass. Photos,
   cards and text are solid. (`liquid-glass.md › Don't use Liquid Glass in the content layer`)
4. **Place matters.** Location is a first-class idea: radius, nearby, here. It should feel calm and
   trustworthy, with no surveillance vibes, and clear about what is shared (`privacy.md`).
5. **Familiar first, Momento second.** Standard patterns for navigation and controls; identity lives in the
   water, the colour, the photos and the voice (`branding.md › Express your brand with familiar components`).

## Colour

Apple neutrals carry the interface; the water carries the colour. Contrast figures are WCAG ratios
(HIG asks for 4.5:1 minimum, `color.md`, `dark-mode.md`).

| Role | Dusk (light) | Moonwater (dark) | Use |
|---|---|---|---|
| **Ink**: primary text | `#1D1D1F` | `#F5F5F7` | Headlines, body, labels on glass |
| **Ink 2**: secondary text | `#424245` | `#AEAEB2` | Subheads, meta |
| **Ink 3**: tertiary text | `#515154` | `#8E8E93` | Hints, captions |
| **Paper**: prints and cards | `#FBFBFD` | `#1C1C1E` / `#2C2C2E` (cards) · prints stay `#FBFBFD` | Photo prints stay light at night, like real objects |
| **Line** | `#D2D2D7` | `rgba(255,255,255,.12)` | Hairlines, separators |
| **Prominent action** | Graphite glass `rgba(29,29,31,.9)`, white label | White glass `rgba(245,245,247,.92)`, `#1D1D1F` label | The one main action per view |
| **Accent**: sunset coral | `#C2410C` (text) · `#E8703F` | `#FF8A5C` | Links, live status, badges. Never a button fill |
| **Focus** | `#0071E3` | `#409CFF` | Keyboard focus ring only |
| **Water**: background only | `#F6D8BC` → `#A97890`, glow `#FF8A5C`, caustics `#FFE3A3` | `#0E232B` → `#02060D`, glow `#6E8FB3`, caustics `#5C86AD` | Never used for text or controls |

Rules:
- **One prominent (graphite) action per view**, two at most (`buttons.md`, `liquid-glass.md › Color budget`).
  Secondary actions are clear glass with Ink labels.
- Labels on glass are monochrome Ink, never coloured (`color.md › Liquid Glass color`).
- The selected tab is a brighter pane of glass, not a colour.
- Coral is for status and links. It is the sunset in the water, echoed once, not a theme colour.

## Type

**The system font, everywhere.** It's what Apple apps use, it's what makes a site feel native instead of
template-made, and it costs nothing to load (`typography.md › Using system fonts`).

| Platform | Text | Headlines | Captions on prints |
|---|---|---|---|
| Apple | SF Pro Text | SF Pro Display | SF Pro Rounded |
| Windows | Segoe UI Variable Text | Segoe UI Variable Display | Segoe UI Variable Text |
| Android | Roboto | Roboto | Roboto |

No Inter, no web fonts, no handwriting fonts. Headlines are **plain Ink, Semibold (600)**: no gradients, no glows, no outlines. Like apple.com, rank comes
from size first, then weight; tracking tightens as size grows.

| Style | Size (web) | Weight | Tracking | Line height | Used for |
|---|---|---|---|---|---|
| Large title | `clamp(3rem, 7vw, 7rem)` | Semibold | -0.025em | 1.04 | Hero and page titles (My albums, Social, Settings) |
| Title 1 | `clamp(1.7rem, 3.2vw, 2.3rem)` | Semibold | -0.02em | 1.08 | Section heads |
| Title 2 | 1.5-1.7rem | Semibold | -0.015em | 1.15 | Sheets, dialogs, cards |
| Subhead | `clamp(1.2rem, 1.6vw, 1.5rem)` | Medium | -0.012em | 1.3 | The grey line under a title, Ink 2 |
| Body | 1rem-1.0625rem | Regular | 0 | 1.45 | Text |
| Button | 0.95rem | Semibold | -0.01em | 1 | Labels |
| Caption | 0.75rem minimum | Medium | 0 | 1.3 | Meta on prints and rows |

Hierarchy comes from size and weight, never from light or thin weights (`typography.md › avoid light font weights`).

## Liquid Glass

Where: the **header bar, its tabs, the notification bell, the account chip, their menus, and sheets and
popovers**. Nowhere else.

How (web approximation, `liquid-glass.md › Cross-platform translation`):

| Property | Dusk | Moonwater |
|---|---|---|
| Fill | white 44% → 20% (top to bottom) | moon blue 20% → navy 28% |
| Backdrop | `blur(16px) saturate(180%) brightness(1.04)` | `blur(16px) saturate(160%) brightness(.92)` |
| Refraction | A lens built for each control (`effects/liquidGlass.js`): an SVG displacement map, drawn for the control's exact size and corner radius, bends the water most at the rim and leaves the middle clear. Chromium only; Safari and Firefox get the blur | same |
| Specular edge | 1px bright top edge, softer bottom edge, 0.5px inner rim | same, dimmer |
| Shadow | soft, long, cool: `0 10px 30px -12px` | deeper |
| Selected tab | a brighter lens of the same glass | same |
| Menus (carry text) | regular variant, 62-78% fill | 72-78% navy |

### How glass answers

| State | What happens |
|---|---|
| Hover | The glass brightens (a white wash, 50% by day, 20% at night) and the specular edge gets stronger |
| Press | The glass dims and compresses to 94-96%, then springs back (`cubic-bezier(.32, 1.4, .5, 1)`) |
| Keyboard focus (Tab, arrow keys) | A 3px focus ring in the accent blue, 2px off the glass, with a soft halo, the way macOS draws focus. Tabs inside the bar get a brighter pane too |
| Selected tab | A brighter lens of the same glass |

Under the header: a **scroll edge effect** (a short blur that fades out), never a solid band
(`layout.md › Differentiate controls from content`).

Accessibility (`liquid-glass.md › Accessibility states`):
- Reduce Transparency: glass becomes solid Paper, nothing blurs or bends.
- Increase Contrast: glass gets a 1.5px Ink edge.
- Reduce Motion: the water stops drifting, nothing bends, presses don't scale.

Code: the "Momento redesign" blocks at the end of `Client/src/styles/glass.css`, and the lenses in
`Client/src/components/effects/liquidGlass.js`.

## Shape, space and depth

- **Radii:** capsules for buttons and tabs (`999px`), 28px for cards and sheets, 22px for menus, 16px for
  grouped lists, 10px for chips, 6px for thumbnails. Photo prints have barely-rounded corners (2px), like paper.
- **Spacing:** a 4px base: 4 / 8 / 12 / 16 / 20 / 24 / 32 / 40 / 48 / 64 / 80 / 96. Side margins 16 on phones
  (20 from 428 wide), 24 on tablets, 40 on desktop, content max 1200. Full standard, with the measured
  audit of the current site: `design-reference/Momento-Spacing-Standard.pdf`.
- **Targets:** 44×44px minimum on touch, 28×28px with a pointer (`accessibility.md`).
- **Depth:** three layers. The water (moving, content) → paper and prints (solid, lifted with soft cool
  shadows) → glass controls (floating, blurring and bending what's under them).

## Motion

- The water drifts slowly on its own; nothing else moves unless touched.
- Glass brightens under the pointer, dims and presses to 94-96% under a tap, and springs back.
- One orchestrated moment: photos falling onto the page as the album fills.
- Reduce Motion: the water is still and springs become fades.

## Voice

Plain, warm, short. Say what happens: "Create an album", "Join with a code", "Scan the code". Never
"Submit". An action keeps its name from button to confirmation.

## Logo brief (for the designer)

The current mark and wordmark are placeholders. The new logo should:
- Work in **one colour** (Ink on light, Cream on dark) before any colour version is considered.
- Sit comfortably on **glass and moving water**: simple silhouette, no fine hairlines, no gradients that
  depend on the background.
- Draw from the world above: a **frame, a lens, a ripple, a drop of light**. One idea, not three.
- Allow **sunset coral** (`#E8703F`) as the only accent colour, sparingly.
- Pair with the system font (SF Pro). A custom wordmark is welcome, but it should feel like it belongs next
  to SF Pro, not compete with it (`branding.md › Consider using a custom font`).
- Avoid: Apple marks or trademarks, camera clichés, lavender or purple (the old palette).

## Known follow-ups

- The site has its own light/dark switch. HIG prefers following the system setting only
  (`dark-mode.md › Avoid offering an app-specific appearance setting`). Worth deciding whether to keep it.
- Screens are checked in Chromium here; SF Pro and Safari's glass need a look on a real Mac or iPhone.
- The spacing standard is applied through the "Spacing standard" block at the end of `glass.css` (tokens,
  one shared edge, 44-point header, button sizes, page rhythm, concentric rows). Page stylesheets still hold
  older rem values underneath it; fold them into `--space-*` tokens as each page is next touched.
