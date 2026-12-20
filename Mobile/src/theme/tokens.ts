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
  /** the page itself, under the water */
  ground: string;
  /** the water's colours with no waves, there until its first frame is drawn */
  still: string;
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
  /** the main button: no colour of its own, only denser glass (`accentCover` of it) than the others */
  accent: string; accentInk: string; accentCover: number;
  /** what's written or drawn on `control` */
  controlInk: string;
  /** the chosen one of a row (dock, sliding tabs): a white pill by day, teal glass at night */
  selected: { fill: string; sheen: string; rim: string };
  /** the bar sliding options lie in (the website's --lg-sheen and --lg-edge): the same for the CSS and for the lens */
  rail: { base: string; top: string; mid: string; low: string; sheen: string; edge: string; glow: string; line: number };
  /** the light wash over the water in a subpage's window, and its lit edge; then a card's sheen and edge */
  windowFace: string; windowRim: string; cardFace: string; cardRim: string;
  /** switches, ticks, sliders */
  control: string;
  danger: string; dangerInk: string;
  /** deep green tinted glass (the QR card's button) */
  deep: string;
  card: string;
  /**
   * How solid glass resting on the water is (1 = it hides the water). The website's glass shows the page through it:
   * clear panes and cards (its GlassCard). The dock stays solid: lists scroll under it, and without the website's
   * frost their words would show through
   */
  see: { clear: number; card: number };
  menu: string; menuCover: number;
  /** pinned bars take their own colour */
  bar: string; dock: string; highlight: string; search: string;
};

export type CssGlass = {
  fill: [string, string, string]; menu: [string, string]; float: [string, string]; hud: [string, string];
  lens: [string, string]; lensInk: string;
  wash: string; washPress: string; spot: string; spotSoft: string;
  rimIn: string; drop: string; cardShadow: string; dockShadow: string; beadShadow: string; lensShadow: string;
};

export const shore: Palette = {
  paper: '#DDEBE3', paper2: '#CBE1D7', print: '#FBFAF3',
  ink: '#14332E', ink2: '#2F4F48', ink3: '#46625B', rule: '#BBD3C9',
  sun: '#F59A3E', link: '#94450A', focus: '#0A66C2', danger: '#B3261E', cherry: '#D9442F', tide: '#2F7F77',
  shade: '#0E2A28', glass: 'rgba(251,250,243,0.82)', backdrop: 'rgba(14,42,40,0.32)', disabledInk: '#5E7670',
  bead: ['#FFD08A', '#F8A54C', '#EE8628'], beadInk: '#2A1606',
  ground: '#DDEBE3',
  still: 'linear-gradient(205deg, #F3C793 0%, #DCD9BC 24%, #BFDCD2 52%, #C6E0D6 74%, #DDDDC2 100%)',
  copperSoft: '#C4650F', focusHalo: 'rgba(10,102,194,0.22)', msgOk: '#1E7B46', msgErr: '#B3261E',
  track: 'rgba(20,51,46,0.07)', input: 'rgba(255,255,255,0.6)', inputBorder: 'rgba(20,51,46,0.22)',
  lg: {
    tint: '#FFFFFF', cover: 0.5, border: 0.85, outline: 0.1, outlineColor: '#0B2A2E', iris: 1,
    // the website since "No orange left" (13-18 December): white glass for buttons, teal for what's on
    accent: '#FFFFFF', accentInk: '#0B1D22', accentCover: 0.9, control: '#2F7F77', controlInk: '#FFFFFF',
    selected: {
      fill: 'rgba(255,255,255,0.42)', sheen: 'linear-gradient(180deg, rgba(255,255,255,0.7), rgba(255,255,255,0.1) 52%, rgba(255,255,255,0.3) 84%, rgba(255,255,255,0.6))',
      rim: 'inset 0px 1.5px 0px #FFFFFF, inset 0px 0px 0px 1px rgba(255,255,255,0.85), 0px 0px 0px 1px rgba(30,50,60,0.16), 0px 5px 14px -5px rgba(20,40,50,0.45)',
    },
    rail: {
      base: 'rgba(255,255,255,0)', top: 'rgba(255,255,255,0.5)', mid: 'rgba(255,255,255,0.08)', low: 'rgba(255,255,255,0.24)',
      sheen: 'linear-gradient(180deg, rgba(255,255,255,0.5), rgba(255,255,255,0.08) 47%, rgba(255,255,255,0.19) 82%, rgba(255,255,255,0.5))',
      edge: 'inset 0px 1.2px 0px rgba(255,255,255,0.9), inset 0px 0px 0px 1px rgba(40,60,70,0.13)',
      glow: 'rgba(255,255,255,0.4)', line: 0.95,
    },
    windowFace: 'linear-gradient(180deg, rgba(255,255,255,0.42), rgba(255,255,255,0.24) 40%, rgba(255,255,255,0.3))',
    windowRim: 'inset 0px 0px 0px 1.5px rgba(255,255,255,0.85), inset 0px 2px 3px rgba(255,255,255,0.9), inset 0px 0px 18px 2px rgba(255,255,255,0.35)',
    cardFace: 'linear-gradient(180deg, rgba(255,255,255,0.5), rgba(255,255,255,0.2) 58%, rgba(255,255,255,0.32))',
    cardRim: 'inset 0px 1px 0px rgba(255,255,255,0.95), inset 0px 0px 0px 1px rgba(40,60,70,0.11), 0px 18px 40px -26px rgba(20,40,50,0.45)',
    danger: '#B93D32', dangerInk: '#FFFFFF', deep: '#173A32',
    card: '#FBFCF8',
    see: { clear: 0.5, card: 0.74 },
    menu: '#FFFFFF', menuCover: 0.62,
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
    dockShadow: '0px 14px 34px -14px rgba(6,30,36,0.45)',
    beadShadow: 'inset 0px 1.5px 0.5px rgba(255,255,255,0.85), inset 0px -3px 8px rgba(190,90,10,0.45), inset 0px 8px 14px -8px rgba(255,255,255,0.7), 0px 12px 26px -12px rgba(238,134,40,0.9)',
    lensShadow: 'inset 0px 1.5px 0.5px #FFFFFF, inset 0px -1px 1px rgba(255,255,255,0.6), inset 0px 0px 0px 1px rgba(255,255,255,0.5), 0px 6px 16px -8px rgba(14,42,40,0.45)',
  },
  scheme: 'light',
};

/** No orange at night (the app's own choice, unlike the website): links, ticks and marks are the water's moonlit blue */
export const moonlight: Palette = {
  paper: '#0A1A1F', paper2: '#061217', print: '#13272D',
  ink: '#EEF3F2', ink2: '#C3D2D1', ink3: '#A9BCBC', rule: '#24393F',
  sun: '#F4F7F6', link: '#9AD4F0', focus: '#6FB2FF', danger: '#FF8A9B', cherry: '#E9506B', tide: '#8ED3CB',
  shade: '#000000', glass: 'rgba(19,39,45,0.82)', backdrop: 'rgba(0,0,0,0.5)', disabledInk: '#8CA0A0',
  bead: ['#FFFFFF', '#EEF3F4', '#D3DEE0'], beadInk: '#0B1D22',
  ground: '#0A1A1F',
  still: 'linear-gradient(205deg, #33454F 0%, #16303B 26%, #06151C 58%, #061820 100%)',
  copperSoft: '#C2E6F7', focusHalo: 'rgba(111,178,255,0.22)', msgOk: '#7FD6A2', msgErr: '#FF8A9B',
  track: 'rgba(238,243,242,0.07)', input: 'rgba(8,28,34,0.5)', inputBorder: 'rgba(238,243,242,0.22)',
  lg: {
    tint: '#8FDCCB', cover: 0.12, border: 0.34, outline: 0, outlineColor: '#0B2A2E', iris: 0.75,
    accent: '#CFEDE6', accentInk: '#FFFFFF', accentCover: 0.2, control: '#3FBFA8', controlInk: '#06201C',
    selected: {
      fill: 'rgba(86,205,184,0.34)', sheen: 'linear-gradient(180deg, rgba(255,255,255,0.3), rgba(255,255,255,0.03) 48%, rgba(120,235,212,0.18))',
      rim: 'inset 0px 1px 0px rgba(255,255,255,0.5), inset 0px 0px 0px 1px rgba(160,245,226,0.5), 0px 4px 16px -4px rgba(70,220,190,0.45)',
    },
    rail: {
      base: 'rgba(6,24,30,0.18)', top: 'rgba(255,255,255,0.19)', mid: 'rgba(255,255,255,0.055)', low: 'rgba(120,225,205,0.17)',
      sheen: 'linear-gradient(180deg, rgba(255,255,255,0.19), rgba(255,255,255,0.055) 47%, rgba(120,225,205,0.14) 82%, rgba(130,230,210,0.36))',
      edge: 'inset 0px 1.2px 0px rgba(255,255,255,0.4), inset 0px 0px 0px 1px rgba(255,255,255,0.13)',
      glow: 'rgba(140,235,215,0.26)', line: 0.5,
    },
    windowFace: 'linear-gradient(180deg, rgba(70,130,138,0.26), rgba(24,62,70,0.2) 40%, rgba(40,90,96,0.24))',
    windowRim: 'inset 0px 0px 0px 1px rgba(255,255,255,0.22), inset 0px 1.5px 2px rgba(255,255,255,0.3), inset 0px 0px 18px 2px rgba(143,220,203,0.08)',
    cardFace: 'linear-gradient(180deg, rgba(70,110,118,0.36), rgba(14,36,44,0.34) 58%, rgba(32,66,74,0.36))',
    cardRim: 'inset 0px 1px 0px rgba(255,255,255,0.24), inset 0px 0px 0px 1px rgba(255,255,255,0.1), 0px 18px 40px -26px rgba(0,0,0,0.7)',
    danger: '#B5324E', dangerInk: '#FFFFFF', deep: '#173A32',
    card: '#14282E',
    see: { clear: 0.56, card: 0.8 },
    menu: '#1A444D', menuCover: 0.72,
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
    dockShadow: '0px 14px 34px -14px rgba(6,30,36,0.45)',
    beadShadow: 'inset 0px 1.5px 0.5px #FFFFFF, inset 0px -3px 8px rgba(120,150,160,0.45), 0px 0px 26px -2px rgba(235,245,255,0.6), 0px 0px 60px -10px rgba(220,235,255,0.45)',
    lensShadow: 'inset 0px 1.5px 0.5px #FFFFFF, inset 0px -1px 1px rgba(255,255,255,0.6), inset 0px 0px 0px 1px rgba(255,255,255,0.5), 0px 0px 22px -2px rgba(235,244,255,0.55), inset 0px 0px 12px rgba(255,255,255,0.18)',
  },
  scheme: 'dark',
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
  /** a window's title */
  windowTitle: { fontFamily: fonts.display, fontSize: 24, lineHeight: 30, letterSpacing: -0.4, fontVariationSettings: "'opsz' 24" },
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
/**
 * The corners of a pill this tall that has a line along its rim (c.lg.selected, c.lg.rail): a hair short of a half
 * circle. At an exact one Android draws the rim in two halves, and whenever the pill, or the window it is in, is scaled
 * by a fraction, their join shows as a fine bright line across the middle
 */
export const pillCorner = (height: number) => height / 2 - 0.5;
export const radius = { pill: 999, popup: 32, card: 28, menu: 22, row: 20, group: 14, chip: 10, print: 2 } as const;
export const size = { tap: 44, btnSm: 36, btn: 44, btnLg: 52 } as const;
/**
 * A window's one margin: everything in it (title, words, buttons, cards, photos, the bar at its foot) starts and ends
 * this far from its edges
 */
export const gutter = 20;
/**
 * A window's scrolling page fades out softly at its top and foot, rather than at a hard line. Android fades that far
 * whether or not the page is scrolled, so the page starts and ends as far in (its paddingTop and paddingBottom).
 */
export const softEdge = { start: 20, end: 36 };
/** the same where a bar floats over the foot: photos are fading well before they pass under it */
export const softBar = { start: softEdge.start, end: 124 };
/** A main page's side margin: 16, and 20 from 428 points wide */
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
  /** the light/dark cross-fade: short, so the change feels immediate (Issue 3) */
  themeFade: 300,
  navFade: 200,
  /** the light a press lets in (GLOW): brightness (the site's 3.55, halved: it is blinding under a finger), least time
      lit (ms), reach and spread in control heights */
  glow: { amount: 1.8, hold: 200, reach: 1.65, spread: 3, reachSmall: 0.7, spreadSmall: 0.7 },
  /** how far a pressed button swells: this scale, but never more than `grow` points each side */
  press: { scale: 1.05, grow: 4 },
  spring: {
    press: spring(16, 0.85),
    hover: spring(15, 0.95),
    slide: spring(16, 0.92),
    /** the sliding lens: to a place (there in about a third of a second), open or shut, and after a finger. None overshoots */
    lensSlide: spring(20, 1),
    lensOpen: spring(22, 1),
    lensFollow: spring(34, 1),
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
