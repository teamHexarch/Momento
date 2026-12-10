/** Website pages the app has its own screen for: a link to one opens that screen, not the browser */
const IN_APP = { '/terms': '/terms', '/privacy': '/privacy' } as const;
type InApp = (typeof IN_APP)[keyof typeof IN_APP];

/**
 * Where a link tapped in a website page shown in the app goes: this same page (or a part of it), one of the app's
 * own screens, or outside the app (the browser).
 */
export function linkTarget(link: string, page: string, site: string): { kind: 'here' } | { kind: 'app'; href: InApp } | { kind: 'out' } {
  // the site itself, not momento.hexarch.org.other.com
  if (!link.startsWith(site) || !/^($|[/?#])/.test(link.slice(site.length))) return { kind: 'out' };
  const path = link.slice(site.length).split(/[?#]/)[0].replace(/\/$/, '') || '/';
  if (path === page) return { kind: 'here' };
  const href = (IN_APP as Record<string, InApp | undefined>)[path];
  return href ? { kind: 'app', href } : { kind: 'out' };
}
