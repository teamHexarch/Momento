/**
 * Shore (light) and Moonlight (dark): the website's colours, from Client/src/styles/design.css, liquid.css and
 * components/shell/GlassKit.tsx. Keep the two in step: a colour changed on the site changes here too.
 * No imports here: the tests read this file with plain Node.
 */
export type Palette = {
  paper: string; paper2: string; print: string;
  ink: string; ink2: string; ink3: string; rule: string;
  sun: string; link: string; focus: string; danger: string; cherry: string; tide: string;
  shade: string; glass: string; backdrop: string; disabledInk: string;
  /** the primary button ("bead"): orange by day, pearl by night */
  bead: [string, string, string]; beadInk: string;
  /** the page itself, behind the five glows (liquid.css) */
  ground: string;
  copperSoft: string; focusHalo: string; msgOk: string; msgErr: string;
  track: string; input: string; inputBorder: string;
  /** the website's computer glass (GlassKit.tsx and liquid.css) */
  lg: Glass;
  /** the CSS glass of design.css, for plain views: gradient stops top to bottom, and box shadows */
  css: CssGlass;
  scheme: 'light' | 'dark';
};

export type Glass = {
  /** clear glass: a wash of `tint` covering `cover` of what it sits on, a white line inside the edge, a faint outline */
  tint: string; cover: number; border: number; outline: number; outlineColor: string;
  /** rainbow rim strength (--iris-a) */
  iris: number;
  /** the main action, and the words on it */
  accent: string; accentInk: string;
  /** switches, ticks, sliders */
  control: string;
  danger: string; dangerInk: string;
  /** deep green tinted glass (the QR card's button) */
  deep: string;
  card: string; cardBorder: number; cardOutline: number;
  menu: string; menuCover: number;
  /** pinned bars take their own colour */
  bar: string; dock: string; highlight: string; search: string;
};

export type CssGlass = {
  fill: [string, string, string]; menu: [string, string]; float: [string, string]; hud: [string, string];
  lens: [string, string]; lensInk: string;
  wash: string; washPress: string; spot: string; spotSoft: string;
  rimIn: string; drop: string; cardShadow: string; cardGlassShadow: string; dockShadow: string; beadShadow: string; lensShadow: string;
};

export const shore: Palette = {
  paper: '#DDEBE3', paper2: '#CBE1D7', print: '#FBFAF3',
  ink: '#14332E', ink2: '#2F4F48', ink3: '#46625B', rule: '#BBD3C9',
  sun: '#F59A3E', link: '#94450A', focus: '#0A66C2', danger: '#B3261E', cherry: '#D9442F', tide: '#2F7F77',
  shade: '#0E2A28', glass: 'rgba(251,250,243,0.82)', backdrop: 'rgba(14,42,40,0.32)', disabledInk: '#5E7670',
  bead: ['#FFD08A', '#F8A54C', '#EE8628'], beadInk: '#2A1606',
  ground: '#EEF3EE',
  copperSoft: '#C4650F', focusHalo: 'rgba(10,102,194,0.22)', msgOk: '#1E7B46', msgErr: '#B3261E',
  track: 'rgba(20,51,46,0.07)', input: 'rgba(251,250,243,0.7)', inputBorder: 'rgba(20,51,46,0.22)',
  lg: {
    tint: '#FFFFFF', cover: 0.34, border: 0.85, outline: 0.1, outlineColor: '#0B2A2E', iris: 1,
    accent: '#EE8A2E', accentInk: '#2A1505', control: '#EE8A2E',
    danger: '#B93D32', dangerInk: '#FFFFFF', deep: '#173A32',
    card: '#FBFCF8', cardBorder: 0.95, cardOutline: 0.07,
    menu: '#FFFFFF', menuCover: 0.82,
    bar: '#FBFCF8', dock: '#FBFCF8', highlight: 'rgba(20,51,46,0.14)', search: '#FFFFFF',
  },
  css: {
    fill: ['rgba(255,255,255,0.30)', 'rgba(255,255,255,0.08)', 'rgba(255,255,255,0.16)'],
    menu: ['rgba(255,255,255,0.78)', 'rgba(255,255,255,0.64)'],
    float: ['rgba(255,255,255,0.86)', 'rgba(255,255,255,0.70)'],
    hud: ['rgba(10,26,31,0.66)', 'rgba(6,18,23,0.58)'],
    lens: ['rgba(255,255,255,0.92)', 'rgba(255,255,255,0.58)'], lensInk: '#14332E',
    wash: 'rgba(255,255,255,0.42)', washPress: 'rgba(255,255,255,0.6)', spot: 'rgba(255,255,255,0.95)', spotSoft: 'rgba(255,255,255,0.35)',
    rimIn: 'inset 0px 1.5px 0.5px rgba(255,255,255,0.95), inset 0px -1px 0.5px rgba(255,255,255,0.55), inset 0px 12px 18px -14px rgba(255,255,255,0.95), inset 0px -14px 20px -16px rgba(255,255,255,0.85)',
    drop: '0px 1px 2px rgba(14,42,40,0.08), 0px 14px 34px -16px rgba(14,42,40,0.45)',
    cardShadow: '0px 1px 2px rgba(14,42,40,0.08), 0px 14px 34px -18px rgba(14,42,40,0.40)',
    cardGlassShadow: '0px 22px 44px -26px rgba(10,40,38,0.35)',
    dockShadow: '0px 14px 34px -14px rgba(6,30,36,0.45)',
    beadShadow: 'inset 0px 1.5px 0.5px rgba(255,255,255,0.85), inset 0px -3px 8px rgba(190,90,10,0.45), inset 0px 8px 14px -8px rgba(255,255,255,0.7), 0px 12px 26px -12px rgba(238,134,40,0.9)',
    lensShadow: 'inset 0px 1.5px 0.5px #FFFFFF, inset 0px -1px 1px rgba(255,255,255,0.6), inset 0px 0px 0px 1px rgba(255,255,255,0.5), 0px 6px 16px -8px rgba(14,42,40,0.45)',
  },
  scheme: 'light',
};

export const moonlight: Palette = {
  paper: '#0A1A1F', paper2: '#061217', print: '#13272D',
  ink: '#EEF3F2', ink2: '#C3D2D1', ink3: '#A9BCBC', rule: '#24393F',
  sun: '#F4F7F6', link: '#FFB27A', focus: '#6FB2FF', danger: '#FF8A80', cherry: '#FF6B5B', tide: '#8ED3CB',
  shade: '#000000', glass: 'rgba(19,39,45,0.82)', backdrop: 'rgba(0,0,0,0.5)', disabledInk: '#8CA0A0',
  bead: ['#FFFFFF', '#EEF3F4', '#D3DEE0'], beadInk: '#0B1D22',
  ground: '#08181E',
  copperSoft: '#FFD2AE', focusHalo: 'rgba(111,178,255,0.22)', msgOk: '#7FD6A2', msgErr: '#FF8A80',
  track: 'rgba(238,243,242,0.07)', input: 'rgba(19,39,45,0.7)', inputBorder: 'rgba(238,243,242,0.22)',
  lg: {
    tint: '#FFFFFF', cover: 0.1, border: 0.34, outline: 0, outlineColor: '#0B2A2E', iris: 0.75,
    accent: '#E6EEEF', accentInk: '#10262B', control: '#3FBFA8',
    danger: '#B93D32', dangerInk: '#FFFFFF', deep: '#173A32',
    card: '#14282E', cardBorder: 0.2, cardOutline: 0.12,
    menu: '#12282E', menuCover: 0.86,
    bar: '#1B333B', dock: '#172C34', highlight: '#3F636C', search: '#1D3B43',
  },
  css: {
    fill: ['rgba(255,255,255,0.13)', 'rgba(255,255,255,0.03)', 'rgba(255,255,255,0.07)'],
    menu: ['rgba(14,34,40,0.82)', 'rgba(10,26,31,0.74)'],
    float: ['rgba(20,40,48,0.86)', 'rgba(10,28,34,0.78)'],
    hud: ['rgba(10,26,31,0.66)', 'rgba(6,18,23,0.58)'],
    lens: ['rgba(255,255,255,0.34)', 'rgba(255,255,255,0.14)'], lensInk: '#FFFFFF',
    wash: 'rgba(255,255,255,0.12)', washPress: 'rgba(255,255,255,0.2)', spot: 'rgba(255,255,255,0.34)', spotSoft: 'rgba(255,255,255,0.1)',
    rimIn: 'inset 0px 1.5px 0.5px rgba(255,255,255,0.55), inset 0px -1px 0.5px rgba(255,255,255,0.18), inset 0px 12px 18px -14px rgba(255,255,255,0.35), inset 0px -14px 20px -16px rgba(255,255,255,0.22)',
    drop: '0px 16px 36px -16px rgba(0,0,0,0.75), 0px 0px 30px -12px rgba(220,235,255,0.22)',
    cardShadow: '0px 1px 2px rgba(0,0,0,0.30), 0px 18px 40px -18px rgba(0,0,0,0.75)',
    cardGlassShadow: '0px 24px 48px -26px rgba(0,0,0,0.70)',
    dockShadow: '0px 14px 34px -14px rgba(6,30,36,0.45)',
    beadShadow: 'inset 0px 1.5px 0.5px #FFFFFF, inset 0px -3px 8px rgba(120,150,160,0.45), 0px 0px 26px -2px rgba(235,245,255,0.6), 0px 0px 60px -10px rgba(220,235,255,0.45)',
    lensShadow: 'inset 0px 1.5px 0.5px #FFFFFF, inset 0px -1px 1px rgba(255,255,255,0.6), inset 0px 0px 0px 1px rgba(255,255,255,0.5), 0px 0px 22px -2px rgba(235,244,255,0.55), inset 0px 0px 12px rgba(255,255,255,0.18)',
  },
  scheme: 'dark',
};

/** The page's five soft glows (liquid.css), first one on top. x, y: share of the page; rx, ry: points; until: where it is gone */
export const glows = {
  places: [
    { x: 0.06, y: 0.08, rx: 832, ry: 608, until: 0.68 },
    { x: 0.96, y: 0.14, rx: 736, ry: 576, until: 0.68 },
    { x: 0.7, y: 0.58, rx: 768, ry: 640, until: 0.7 },
    { x: 0.14, y: 0.82, rx: 864, ry: 672, until: 0.7 },
    { x: 0.92, y: 0.96, rx: 768, ry: 608, until: 0.7 },
  ],
  light: ['rgba(255,168,88,0.62)', 'rgba(64,196,178,0.60)', 'rgba(255,128,130,0.38)', 'rgba(98,164,255,0.42)', 'rgba(255,168,88,0.36)'],
  dark: ['rgba(214,110,40,0.55)', 'rgba(24,150,140,0.62)', 'rgba(150,62,120,0.48)', 'rgba(42,96,190,0.50)', 'rgba(214,110,40,0.34)'],
};

/** Fonts embedded by the expo-font plugin (app.json); on Android a family is the file's name */
export const fonts = {
  display: 'Newsreader',
  body: 'Switzer-Regular',
  bodyMedium: 'Switzer-Medium',
  bodySemibold: 'Switzer-Semibold',
  hand: 'ShantellSans',
};

/** The website's phone type ramp (design.css, under 600 px). Newsreader is already weight 500; opsz follows the size */
export const type = {
  hero: { fontFamily: fonts.display, fontSize: 52, lineHeight: 56, letterSpacing: -1.3, fontVariationSettings: "'opsz' 52" },
  display: { fontFamily: fonts.display, fontSize: 40, lineHeight: 44, letterSpacing: -1, fontVariationSettings: "'opsz' 40" },
  title: { fontFamily: fonts.display, fontSize: 28, lineHeight: 32, letterSpacing: -0.56, fontVariationSettings: "'opsz' 28" },
  title2: { fontFamily: fonts.display, fontSize: 22, lineHeight: 28, letterSpacing: -0.33, fontVariationSettings: "'opsz' 22" },
  lede: { fontFamily: fonts.bodyMedium, fontSize: 20, lineHeight: 24, letterSpacing: -0.2 },
  heading: { fontFamily: fonts.bodySemibold, fontSize: 17, lineHeight: 24 },
  body: { fontFamily: fonts.body, fontSize: 17, lineHeight: 24 },
  bodyStrong: { fontFamily: fonts.bodyMedium, fontSize: 17, lineHeight: 24 },
  small: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 16 },
  label: { fontFamily: fonts.bodySemibold, fontSize: 12, lineHeight: 16, letterSpacing: 1.2, textTransform: 'uppercase' },
  hand: { fontFamily: fonts.hand, fontSize: 16, lineHeight: 22 },
  button: { fontFamily: fonts.bodySemibold, fontSize: 15, lineHeight: 20, letterSpacing: -0.15 },
  buttonSm: { fontFamily: fonts.bodySemibold, fontSize: 13, lineHeight: 16, letterSpacing: -0.13 },
  buttonLg: { fontFamily: fonts.bodySemibold, fontSize: 17, lineHeight: 22, letterSpacing: -0.17 },
} as const;

/** The 4-point grid */
export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48, 16: 64, 20: 80, 24: 96 } as const;
export const radius = { pill: 999, card: 28, menu: 22, row: 20, group: 14, chip: 10, print: 2 } as const;
export const size = { tap: 44, btnSm: 32, btn: 44, btnLg: 52 } as const;
/** The page's side margin: 16, and 20 from 428 points wide */
export const margin = (width: number) => (width >= 428 ? 20 : 16);

/** A website spring (engine.ts: omega rad/s, zeta damping ratio) as Reanimated's, with mass 1 */
export const spring = (omega: number, zeta: number) => ({ mass: 1, stiffness: omega * omega, damping: 2 * zeta * omega });

export const motion = {
  /** cubic-bezier control points, for Easing.bezier(...) */
  ease: {
    out: [0.16, 1, 0.3, 1],
    spring: [0.32, 1.4, 0.5, 1],
    glide: [0.22, 1, 0.36, 1],
    reveal: [0.4, 0, 0.6, 1],
  },
  themeFade: 600,
  navFade: 160,
  /** the light a press lets in (GLOW): brightness (the site's 3.55, halved: it is blinding under a finger), least time
      lit (ms), reach and spread in control heights */
  glow: { amount: 1.8, hold: 200, reach: 1.65, spread: 3, reachSmall: 0.7, spreadSmall: 0.7 },
  /** how far a pressed button swells: this scale, but never more than `grow` points each side */
  press: { scale: 1.08, grow: 6 },
  spring: {
    press: spring(16, 0.6),
    hover: spring(15, 0.95),
    slide: spring(14, 0.75),
    drag: spring(40, 0.999),
    dropletOut: spring(5, 0.72),
    dropletIn: spring(13, 0.7),
    budBody: spring(9, 0.6),
    budOut: spring(10.8, 0.75),
    budIn: spring(31.46, 1),
    lightRise: spring((2 * Math.PI) / 0.24, 0.8),
    lightFade: spring((2 * Math.PI) / 0.42, 1),
    glowRise: spring(60, 1),
    glowFade: spring(5.5, 1),
    glowSpread: spring(5, 1),
    pullRelease: spring((2 * Math.PI) / 0.5, 0.58),
  },
} as const;

/** The six game colours (games.css) */
export const gameColours = ['#3BA4F5', '#FFB020', '#FF5A5F', '#2FCB8E', '#2F7F77', '#FF4FA3'];
