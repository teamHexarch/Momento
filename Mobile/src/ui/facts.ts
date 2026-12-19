/**
 * Short facts on a line ("16 photos · 4 guests"). One too long for the line moves down whole; a long one, an address, may
 * still break. Each keeps its own direction (the invisible marks round it), so "12 Collins Street" keeps its number in
 * front in Arabic and Urdu
 */
export const facts = (parts: (string | false | null | undefined)[]) =>
  parts.filter((p): p is string => !!p).map((p) => `\u2068${p.length <= 24 ? p.replaceAll(' ', '\u00A0') : p}\u2069`).join(' · ');
