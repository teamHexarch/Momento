/**
 * Settings' pages, in the order the Settings tab lists them (Audit #2 Issue 19). Each opens at /settings/<name>.
 * No imports here: the tests read this file with plain Node.
 */
export const SECTIONS = ['account', 'permissions', 'accessibility', 'storage', 'help'] as const;
export type SettingsSection = (typeof SECTIONS)[number];

export const isSection = (s: unknown): s is SettingsSection => (SECTIONS as readonly unknown[]).includes(s);

/**
 * Where the app opens again after a restart it made itself (a change to or from Arabic or Urdu turns the layout
 * round): a Settings page opens over the Settings tab, so Back still goes to Settings
 */
export function resumeSteps(path: string): string[] {
  const m = /^\/settings\/([^/?#]+)$/.exec(path);
  return m && isSection(m[1]) ? ['/settings', path] : [path];
}
