/**
 * The inbox in three parts, most important first, so what needs an answer isn't lost among new photos:
 *   needs     something only you can do: let someone in, answer a group invite, add photos before an album closes
 *   you       news about you: you won, you're in, your photo was approved or declined
 *   activity  what others did: new photos, joins, likes and reactions
 * Pure (no React Native), so it can be tested.
 */
export type Level = 'needs' | 'you' | 'activity';
export const LEVELS: readonly Level[] = ['needs', 'you', 'activity'];

type Item = {
  id: string; type: string; read: boolean; at: string; emoji?: string; count?: number;
  by?: string; albumName?: string; gameTitle?: string; text: string; body?: string;
};

const NEEDS = new Set(['request', 'invite', 'closing']);
const YOU = new Set(['game-won', 'approved', 'review-approved', 'review-declined']);

export function levelOf(type: string): Level {
  return NEEDS.has(type) ? 'needs' : YOU.has(type) ? 'you' : 'activity';
}

/**
 * Where one notification goes. An album that has already stopped taking photos needs nothing more from you, so it is
 * news, not a to-do: the server only adds its "Add any last photos…" line while the album is still open.
 */
export function levelOfItem(n: { type: string; body?: string }): Level {
  if (n.type === 'closing' && !n.body) return 'you';
  return levelOf(n.type);
}

/** The small badge on the avatar: what kind of notification it is at a glance */
export function iconOf(type: string) {
  switch (type) {
    case 'request': return 'userPlus' as const;
    case 'invite': return 'users' as const;
    case 'closing': return 'lock' as const;
    case 'game-won': return 'star' as const;
    case 'approved': case 'review-approved': return 'check' as const;
    case 'review-declined': return 'eyeOff' as const;
    case 'photos': return 'image' as const;
    case 'joined': return 'enter' as const;
    case 'like': case 'reaction': return 'smile' as const;
    default: return 'bell' as const;
  }
}

/**
 * The list without join requests that are settled: answered in the album's settings or on the website, let in another
 * way, or taken back. The server keeps those in the inbox, still asking, but each album you host says who is waiting.
 * `albums` null: not known just now, so everything stays.
 */
export function stillWaiting<T extends { type: string; albumId?: string; actor?: { id: string } }>(
  list: readonly T[], albums: readonly { id: string; requests?: readonly { user: string; status: string }[] }[] | null,
): T[] {
  if (!albums) return [...list];
  return list.filter((n) => {
    if (n.type !== 'request' || !n.actor?.id) return true;
    const album = albums.find((a) => a.id === n.albumId);
    if (!album) return false;   // the album is gone, or no longer yours to answer for
    return !album.requests || album.requests.some((r) => r.user === n.actor?.id && r.status !== 'declined');
  });
}

export type Group<T> = { level: Level; items: T[]; unread: number };

/** The list in its three parts (newest first within each, as the server sends them); empty parts are left out */
export function groupNotifications<T extends Item>(list: readonly T[]): Group<T>[] {
  return LEVELS
    .map((level) => {
      const items = list.filter((n) => levelOfItem(n) === level);
      return { level, items, unread: items.filter((n) => !n.read).length };
    })
    .filter((g) => g.items.length > 0);
}

type T = (en: string, ...values: (string | number)[]) => string;

/**
 * The words, in the app's language (the server sends English only). Where the server leaves out what a sentence needs
 * (a group's name, when an album closes), its own English words are kept.
 */
export function wordsOf(n: Item, t: T): { text: string; body?: string } {
  const by = n.by || t('Someone');
  const album = n.albumName || t('an album');
  switch (n.type) {
    case 'like': return { text: t('$1 liked your photo in $2', by, album) };
    case 'reaction': return { text: n.emoji ? t('$1 reacted $2 to your photo in $3', by, n.emoji, album) : n.text };
    case 'joined': return { text: t('$1 joined $2', by, album) };
    case 'request': return { text: t('$1 asked to join $2', by, album), body: t('Approve or decline them here, or in the album’s settings.') };
    case 'approved': return { text: t('You’re in! $1 is ready for your photos', album) };
    case 'photos': return { text: (n.count ?? 1) === 1 ? t('$1 added a photo to $2', by, album) : t('$1 added %2 photos to $3', by, n.count!, album) };
    case 'review-approved': return { text: t('Your photo was approved and is now in $1', album), body: t('Thanks for asking. Everyone in the album can see it now.') };
    case 'review-declined': return { text: t('Our team reviewed your photo for $1 and declined it', album), body: t('It stays private and is deleted after 30 days.') };
    case 'closing': return { text: n.text, body: n.body ? t('Add any last photos before it’s kept for good.') : undefined };
    case 'game-won': return { text: t('You won $1 at $2! 🏆', n.gameTitle || t('a game'), album), body: t('Open the event to see the final standings.') };
    default: return { text: n.text, body: n.body };
  }
}

/**
 * What's left of a list once "Clear all" up to `before` (the newest the inbox showed) is done: only what came after,
 * as the server keeps it. Without `before` everything goes. Used while the clear waits for its Undo.
 */
export function afterClear<T extends { at: string }>(list: T[], before?: string): T[] {
  if (!before) return [];
  const cut = Date.parse(before);
  if (Number.isNaN(cut)) return list;
  return list.filter((n) => Date.parse(n.at) > cut);
}
