/**
 * Shore (light) and Moonlight (dark): the website's colours, from Client/src/styles/design.css.
 * Keep the two in step: a colour changed on the site changes here too.
 */
export type Palette = {
  paper: string; paper2: string; print: string;
  ink: string; ink2: string; ink3: string; rule: string;
  sun: string; link: string; focus: string; danger: string; cherry: string; tide: string;
  shade: string; glass: string; backdrop: string; disabledInk: string;
  /** the primary button ("bead"): orange by day, pearl by night */
  bead: [string, string, string]; beadInk: string;
  scheme: 'light' | 'dark';
};

export const shore: Palette = {
  paper: '#DDEBE3', paper2: '#CBE1D7', print: '#FBFAF3',
  ink: '#14332E', ink2: '#2F4F48', ink3: '#46625B', rule: '#BBD3C9',
  sun: '#F59A3E', link: '#94450A', focus: '#0A66C2', danger: '#B3261E', cherry: '#D9442F', tide: '#2F7F77',
  shade: '#0E2A28', glass: 'rgba(251,250,243,0.82)', backdrop: 'rgba(14,42,40,0.32)', disabledInk: '#5E7670',
  bead: ['#FFD08A', '#F8A54C', '#EE8628'], beadInk: '#2A1606',
  scheme: 'light',
};

export const moonlight: Palette = {
  paper: '#0A1A1F', paper2: '#061217', print: '#13272D',
  ink: '#EEF3F2', ink2: '#C3D2D1', ink3: '#A9BCBC', rule: '#24393F',
  sun: '#F4F7F6', link: '#FFB27A', focus: '#6FB2FF', danger: '#FF8A80', cherry: '#FF6B5B', tide: '#8ED3CB',
  shade: '#000000', glass: 'rgba(19,39,45,0.82)', backdrop: 'rgba(0,0,0,0.5)', disabledInk: '#8CA0A0',
  bead: ['#FFFFFF', '#EEF3F4', '#D3DEE0'], beadInk: '#0B1D22',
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

/** The 4-point grid */
export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48, 16: 64 } as const;
export const radius = { pill: 999, card: 28, menu: 22, row: 20, chip: 10 } as const;
export const size = { tap: 44, btnSm: 32, btn: 44, btnLg: 52 } as const;

/** The six game colours (games.css) */
export const gameColours = ['#3BA4F5', '#FFB020', '#FF5A5F', '#2FCB8E', '#2F7F77', '#FF4FA3'];
