import type {
  AlbumDetail, AlbumList, AlbumSummary, AppNotification, Comment, Config, Device, GameRound, GamesAnswer, Group, Photo, User,
} from '@/api/types';
import type { Place } from '@/join/places';

/**
 * Dev mode's pretend server: a demo account with albums, photos, groups, games and notifications, kept in memory.
 * Every call the app makes is answered here instead of by api.hexarch.org, so nothing is read from or written to the
 * real server, and pressing any button is safe. Changes (a new album, a bookmark) last until dev mode is left.
 */

const day = 86400000;
const now = () => Date.now();
const iso = (ms: number) => new Date(ms).toISOString();
/** Demo pictures: public stock photos, the same one for the same seed every time */
const pic = (seed: string, w = 900, h = 1200) => `https://picsum.photos/seed/momento-${seed}/${w}/${h}`;

function photo(album: string, i: number, by: string, mine = false): Photo {
  const id = `${album}-p${i}`;
  return {
    id, url: pic(id), thumbnailUrl: pic(id, 360, 480), miniUrl: pic(id, 120, 160), downloadUrl: pic(id),
    // over several days, taken a while before they were added, and a few with no date from the camera, to sort by
    by, mine, at: iso(now() - (i + Math.floor(i / 5) * 19) * 3600000), takenAt: i % 7 === 3 ? null : iso(now() - (i + Math.floor(i / 5) * 19 + (i % 3) * 9) * 3600000), name: `IMG_${2040 + i}.jpg`, size: 2400000,
    reactions: i % 3 === 0 ? { '❤️': 3, '😂': 1 } : {}, reaction: i % 4 === 0 ? '❤️' : null, commentCount: i % 5 === 0 ? 2 : 0,
    bookmarked: i === 2,
  };
}

type Demo = {
  user: User;
  albums: AlbumSummary[];
  photos: Record<string, Photo[]>;
  groups: Group[];
  notifications: AppNotification[];
  comments: Record<string, Comment[]>;
  /** photos you hid from your own view, and the bin: photos taken out of their albums for 30 days */
  hidden: string[];
  trash: Binned[];
};
type Binned = Photo & { albumId: string; deletedAt: string };

function fresh(): Demo {
  const user: User = {
    id: 'demo-user', name: 'Demo Person', email: 'demo@example.com', emailVerified: true, hasPassword: true, providers: ['password'],
    notify: { photos: true, closing: true, recap: true, activity: true, feedback: true },
  };
  const guests = ['Aisha', 'Ben', 'Chloe', 'Dev', 'Elif'];
  const live: AlbumSummary = {
    id: 'demo-live', name: 'Rooftop Birthday', date: iso(now()).slice(0, 10), place: 'Sky Bar, Melbourne', saved: true,
    venue: { address: '12 Collins Street, Melbourne', lat: -37.8136, lng: 144.9631 },
    startsAt: iso(now() - 2 * 3600000), endsAt: iso(now() + 3 * 3600000), uploadLeadMin: 60,
    role: 'host', status: 'live', live: true, open: true, joiningOpen: true, locationRequired: false, visibility: 'invite',
    zone: { lat: -37.8136, lng: 144.9631, radiusM: 1000 }, code: 'MOM4821',
    photos: 18, mine: 6, guests: 5, pics: [], hostName: user.name, hostIsYou: true, games: true, allowComments: true, waiting: 1,
    requests: [{ user: 'demo-req', name: 'Farah', status: 'pending', at: iso(now() - 600000) }],
  };
  const trip: AlbumSummary = {
    id: 'demo-trip', name: 'Summer in Lisbon', date: iso(now() - 40 * day).slice(0, 10), place: 'Lisbon, Portugal', saved: false,
    role: 'guest', status: 'open', live: true, open: true, anytimeUploads: true, visibility: 'invite', code: 'LIS2207',
    photos: 24, mine: 3, guests: 4, pics: [], hostName: 'Chloe', hostIsYou: false, allowComments: true,
    group: { id: 'demo-group', name: 'Uni friends' },
  };
  const past: AlbumSummary = {
    id: 'demo-past', name: 'Game Night', date: iso(now() - 12 * day).slice(0, 10), place: 'Ben’s place', saved: false,
    startsAt: iso(now() - 12 * day), endsAt: iso(now() - 12 * day + 5 * 3600000),
    role: 'guest', status: 'closed', live: false, open: false, visibility: 'public', code: 'GAM1190',
    photos: 9, mine: 2, guests: 7, pics: [], hostName: 'Ben', hostIsYou: false, games: true,
  };
  const albums = [live, trip, past];
  const photos: Record<string, Photo[]> = {};
  for (const a of albums) {
    photos[a.id] = Array.from({ length: a.photos }, (_, i) => {
      const mine = i < a.mine;
      return photo(a.id, i + 1, mine ? user.name : guests[i % guests.length], mine);
    });
    a.pics = photos[a.id].slice(0, 4).map((p) => p.thumbnailUrl);
    a.cover = photos[a.id][0].thumbnailUrl;
  }
  const groups: Group[] = [{
    id: 'demo-group', name: 'Uni friends', role: 'owner', inviteCode: 'GRP5512',
    members: [
      { id: user.id, name: user.name, role: 'owner', you: true, since: iso(now() - 200 * day) },
      ...guests.slice(0, 3).map((n, i) => ({ id: `demo-m${i}`, name: n, role: 'member' as const, you: false, since: iso(now() - (100 - i) * day) })),
    ],
  }];
  const note = (n: Partial<AppNotification> & Pick<AppNotification, 'id' | 'type' | 'title' | 'text'>, ago: number, read = false): AppNotification =>
    ({ read, at: iso(now() - ago), ...n });
  const notifications = [
    note({ id: 'n1', type: 'request', title: 'Farah wants to join', text: 'Rooftop Birthday', albumId: live.id, albumName: live.name, by: 'Farah', actor: { id: 'demo-req', name: 'Farah' } }, 600000),
    note({ id: 'n2', type: 'photos', title: 'Aisha added 4 photos', text: 'Rooftop Birthday', albumId: live.id, albumName: live.name, by: 'Aisha', count: 4, thumbUrl: photos[live.id][7].thumbnailUrl }, 1800000),
    note({ id: 'n3', type: 'reaction', title: 'Ben reacted ❤️ to your photo', text: 'Summer in Lisbon', albumId: trip.id, albumName: trip.name, emoji: '❤️', by: 'Ben', photoId: photos[trip.id][0].id, thumbUrl: photos[trip.id][0].thumbnailUrl }, 5 * 3600000),
    note({ id: 'n4', type: 'closing', title: 'Uploads close in 3 hours', text: 'Rooftop Birthday', albumId: live.id, albumName: live.name }, 8 * 3600000, true),
    note({ id: 'n5', type: 'game-won', title: 'You won the poll', text: 'Game Night', albumId: past.id, albumName: past.name, gameTitle: 'Best dressed' }, 11 * day, true),
  ];
  // something to see under Deleted and Hidden: others' photos hidden in two albums, and one of yours in the bin. Picked
  // for bright pictures (the stock photos for some seeds are nearly black, which looked like pictures not loading)
  const hidden = [photos[trip.id][4].id, photos[trip.id][14].id, photos[live.id][13].id];
  const [gone] = photos[live.id].splice(1, 1);
  live.pics = photos[live.id].slice(0, 4).map((p) => p.thumbnailUrl);
  const trash: Binned[] = [{ ...gone, albumId: live.id, deletedAt: iso(now() - day) }];
  return { user, albums, photos, groups, notifications, comments: {}, hidden, trash };
}

let demo = fresh();
/** Back to the demo as it starts (on entering dev mode) */
export function resetDemo() { demo = fresh(); }

const config: Config = {
  captcha: null, googleClientId: null, mapsApiKey: null, termsVersion: 'demo',
  features: { groups: true, push: false, gameTypes: ['poll', 'trivia', 'crop', 'bingo', 'battle', 'contest'] },
  uploads: { maxPhotoMB: 25, maxRawMB: 100, direct: true },
};

const devices = (): Device[] => [
  { id: 'demo-d1', name: 'Android • Momento · This phone', lastActiveAt: iso(now()), expiresAt: iso(now() + 30 * day), current: true },
  { id: 'demo-d2', name: 'Windows • Edge', lastActiveAt: iso(now() - 3 * day), expiresAt: iso(now() + 20 * day) },
];

function poll(album: string): GameRound {
  return {
    id: `${album}-g1`, type: 'poll', title: 'Best dressed', status: 'live', startedAt: iso(now() - 900000), endedAt: null,
    endsAt: iso(now() + 1800000), minutes: 45, untilEventEnds: false, question: 'Who’s the best dressed tonight?', total: 7, myChoice: null,
    options: [
      { id: 0, text: 'Aisha', votes: 3, percent: 43 }, { id: 1, text: 'Ben', votes: 2, percent: 29 },
      { id: 2, text: 'Chloe', votes: 2, percent: 28 },
    ],
  };
}

function games(album: string): GamesAnswer {
  return {
    enabled: true, off: false, host: album === 'demo-live', pollEveryMs: 60000, rounds: [poll(album)],
    leaderboard: [{ rank: 1, name: 'Aisha', points: 40, mine: false }, { rank: 2, name: demo.user.name, points: 25, mine: true }],
    winsBoard: [{ rank: 1, name: 'Aisha', wins: 2, points: 40, mine: false }, { rank: 2, name: demo.user.name, wins: 1, points: 25, mine: true }],
    myPoints: 25, myWins: 1,
  };
}

const album = (id: string) => demo.albums.find((a) => a.id === id);
const allPhotos = () => Object.values(demo.photos).flat();
const albumOf = (photoId: string) => Object.keys(demo.photos).find((a) => demo.photos[a].some((p) => p.id === photoId));
const hiddenIn = (albumId: string) => demo.hidden.filter((id) => demo.photos[albumId]?.some((p) => p.id === id)).length;
const trashIn = (albumId?: string) => demo.trash.filter((p) => !albumId || p.albumId === albumId);
/** the bin's photos a restore or purge is for: the ones listed, or all of them (in one album) */
const binnedFor = (b: Record<string, unknown>) => (b.all ? trashIn(b.album as string | undefined) : demo.trash.filter((p) => ((b.photoIds as string[]) ?? []).includes(p.id)));
const code = () => Array.from({ length: 7 }, (_, i) => (i < 3 ? 'ABCDEFGHJKLMNPQRSTUVWXYZ' : '0123456789')[Math.floor(Math.random() * (i < 3 ? 24 : 10))]).join('');

/** The demo server's answer to one call: its status and JSON body */
export function demoAnswer(method: string, url: string, body: unknown): { status: number; data: unknown } {
  const [path, query = ''] = url.replace(/^https?:\/\/[^/]+/, '').split('?');
  const q = new URLSearchParams(query);
  const b = (body ?? {}) as Record<string, unknown>;
  const ok = (data: unknown = { ok: true }) => ({ status: 200, data });
  const missing = () => ({ status: 404, data: { error: 'Not in the demo.' } });
  const m = (re: RegExp) => path.match(re);
  let x: RegExpMatchArray | null;

  // the account
  if (path === '/api/config') return ok(config);
  if (path === '/api/auth/me') {
    if (method === 'PATCH') { demo.user = { ...demo.user, ...(b.name ? { name: String(b.name) } : {}), notify: { ...demo.user.notify, ...(b.notify as object) } }; return ok({ user: demo.user }); }
    if (method === 'DELETE') return ok();
    return ok({ user: demo.user });
  }
  if (path === '/api/auth/consent') return ok({ current: { tos: 'demo', privacy: 'demo' }, upToDate: true });
  if (path === '/api/auth/devices') return ok({ devices: devices(), max: 5, count: 2 });
  if (path === '/api/auth/devices/sign-out-others') return ok({ signedOut: 1 });
  if (path === '/api/auth/me/export') return ok({ user: demo.user, albums: demo.albums });
  if (path === '/api/auth/avatar') return ok({ user: demo.user });
  if (path.startsWith('/api/auth/')) return ok({ user: demo.user, ticket: 'demo' });

  // albums
  if (path === '/api/albums' && method === 'GET') {
    const list: AlbumList = {
      albums: demo.albums, trashCount: demo.trash.length, hiddenCount: demo.hidden.length,
      feed: [{ albumId: 'demo-live', by: 'Aisha', n: 4, pics: demo.photos['demo-live'].slice(6, 10).map((p) => p.thumbnailUrl), at: iso(now() - 1800000) }],
      invites: [{ id: 'demo-inv', code: 'BEA3301', name: 'Beach Day', date: iso(now() + 5 * day).slice(0, 10), place: 'St Kilda', by: 'Elif', at: iso(now() - day) }],
    };
    return ok(list);
  }
  if (path === '/api/albums' && method === 'POST') {
    // the server's rule for an event's zone (albumController.js readEventFields)
    const radiusM = Number((b.zone as { radiusM?: number } | undefined)?.radiusM);
    if (b.kind === 'event' && !(Number.isInteger(radiusM) && radiusM >= 1000 && radiusM <= 10000)) return { status: 400, data: { error: 'Choose a zone between 1 km and 10 km.' } };
    const made: AlbumSummary = {
      id: `demo-${now()}`, name: String(b.name ?? 'New album'), date: String(b.date ?? iso(now()).slice(0, 10)), place: b.place as string | undefined,
      saved: false, role: 'host', status: 'open', live: true, open: true, anytimeUploads: !b.startsAt, code: code(),
      startsAt: b.startsAt as string | undefined, endsAt: b.endsAt as string | undefined, venue: b.venue as AlbumSummary['venue'],
      zone: b.zone as AlbumSummary['zone'],
      photos: 0, mine: 0, guests: 0, pics: [], hostName: demo.user.name, hostIsYou: true, visibility: (b.visibility as string) ?? 'invite',
    };
    demo.albums.unshift(made);
    demo.photos[made.id] = [];
    return ok({ album: made });
  }
  if (path === '/api/albums/join') { const a = demo.albums[1]; return ok({ already: true, album: a }); }
  if ((x = m(/^\/api\/albums\/preview\/(.+)$/))) {
    const a = demo.albums.find((al) => al.code === decodeURIComponent(x![1]).replace(/-/g, '').toUpperCase()) ?? demo.albums[0];
    return ok({
      album: { code: a.code, name: a.name, date: a.date, place: a.place, venue: a.venue, startsAt: a.startsAt, endsAt: a.endsAt, status: a.status, live: a.live,
        hostName: a.hostName, photos: a.photos, guests: a.guests, visibility: a.visibility, cover: a.cover,
        joining: { open: true, needsLocation: false, approval: false } },
      signedIn: true, member: true,
    });
  }
  if ((x = m(/^\/api\/albums\/([^/]+)\/games\/([^/]+)\/pair$/))) return ok({ pair: null, reason: 'Not in the demo' });
  if ((x = m(/^\/api\/albums\/([^/]+)\/games\/([^/]+)(\/.*)?$/))) {
    const g = poll(x[1]);
    if (method === 'POST' && x[3] === '/vote' && g.type === 'poll') { g.myChoice = Number(b.option ?? b.choice ?? 0); }
    return ok({ game: g });
  }
  if ((x = m(/^\/api\/albums\/([^/]+)\/games$/))) return method === 'POST' ? ok({ game: poll(x[1]) }) : ok(games(x[1]));
  if ((x = m(/^\/api\/albums\/([^/]+)\/save$/))) { const a = album(x[1]); if (a) a.saved = !!b.saved; return ok({ saved: !!b.saved }); }
  if ((x = m(/^\/api\/albums\/([^/]+)\/hidden$/))) {
    const ids = (b.photoIds as string[]) ?? [];
    demo.hidden = b.hidden === false ? demo.hidden.filter((id) => !ids.includes(id)) : [...new Set([...demo.hidden, ...ids])];
    return ok({ hiddenCount: hiddenIn(x[1]) });
  }
  if ((x = m(/^\/api\/albums\/([^/]+)\/photos\/known$/))) return ok({ known: [] });
  if ((x = m(/^\/api\/albums\/([^/]+)\/uploads$/))) return ok({ uploads: [], skipped: [], tooBig: [], expiresIn: 0 });
  if ((x = m(/^\/api\/albums\/([^/]+)\/checks/))) return ok({ checks: [] });
  if ((x = m(/^\/api\/albums\/([^/]+)\/cover$/))) return ok({ album: album(x[1]) });
  if ((x = m(/^\/api\/albums\/([^/]+)\/(consent|remind|membership|uploads\/process)$/))) return ok();
  if ((x = m(/^\/api\/albums\/([^/]+)$/))) {
    const a = album(x[1]);
    if (!a) return missing();
    if (method === 'PATCH') { Object.assign(a, b); return ok({ album: a }); }
    if (method === 'DELETE') { demo.albums = demo.albums.filter((al) => al.id !== a.id); return ok(); }
    const by = q.get('sort_by');
    const list = (demo.photos[a.id] ?? []).filter((p) => !demo.hidden.includes(p.id))
      .sort((p, r) => (by === 'uploader' ? p.by.localeCompare(r.by) : by === 'taken' ? Date.parse(r.takenAt || r.at!) - Date.parse(p.takenAt || p.at!) : 0));
    if (q.has('since')) return ok({ photos: [], removed: [], total: list.length, nextSince: now() });
    const detail: AlbumDetail = { ...a, hiddenCount: hiddenIn(a.id), trashCount: trashIn(a.id).length, uploadConsent: { termsVersion: 'demo', at: iso(now()) }, termsVersion: 'demo' };
    return ok({ album: detail, photos: list, checks: [], total: list.length, nextBefore: null, nextSince: now() });
  }

  // photos
  if (path === '/api/photos/bookmarked') return ok({ photos: allPhotos().filter((p) => p.bookmarked) });
  if ((x = m(/^\/api\/photos\/([^/]+)\/bookmark$/))) { const p = allPhotos().find((ph) => ph.id === x![1]); if (p) p.bookmarked = !!b.bookmarked; return ok({ bookmarked: !!b.bookmarked }); }
  if ((x = m(/^\/api\/photos\/([^/]+)\/reaction$/))) {
    const p = allPhotos().find((ph) => ph.id === x![1]);
    const emoji = (b.emoji as string | null) ?? null;
    const reactions = { ...(p?.reactions ?? {}) };
    if (p?.reaction) reactions[p.reaction] = Math.max(0, (reactions[p.reaction] ?? 1) - 1);
    if (emoji) reactions[emoji] = (reactions[emoji] ?? 0) + 1;
    if (p) { p.reactions = reactions; p.reaction = emoji; }
    return ok({ reactions, reaction: emoji });
  }
  if ((x = m(/^\/api\/photos\/([^/]+)\/reactions$/))) return ok({ people: [{ name: 'Aisha', emoji: '❤️' }, { name: 'Ben', emoji: '😂' }] });
  if ((x = m(/^\/api\/photos\/([^/]+)\/comments(\/.*)?$/))) {
    const id = x[1];
    const list = (demo.comments[id] ??= [
      { id: `${id}-c1`, text: 'Such a good shot!', by: 'Chloe', at: iso(now() - 3600000) },
      { id: `${id}-c2`, text: 'Haha I love this', by: 'Dev', at: iso(now() - 1800000) },
    ]);
    if (method === 'POST') {
      const c: Comment = { id: `${id}-c${now()}`, text: String(b.text ?? ''), by: demo.user.name, at: iso(now()), mine: true, canDelete: true };
      list.push(c);
      return ok({ comment: c, commentCount: list.length });
    }
    if (method === 'DELETE') { demo.comments[id] = list.filter((c) => !x![2]?.endsWith(c.id)); return ok(); }
    return ok({ comments: list, allowComments: true });
  }
  if (path.startsWith('/api/photos/')) return ok();

  // bin and hidden
  // as the server: the host deletes any photo in their album, anyone else only the ones they added
  if (path === '/api/trash' && method === 'GET') {
    return ok({ photos: trashIn(q.get('album') ?? undefined).map((p) => ({
      ...p, albumName: album(p.albumId)?.name ?? '', host: album(p.albumId)?.role === 'host', deletedBy: 'You',
      purgeAt: iso(new Date(p.deletedAt).getTime() + 30 * day),
    })) });
  }
  if (path === '/api/trash') {
    const ids = (b.photoIds as string[]) ?? [];
    let moved = 0;
    for (const id of ids) {
      const a = albumOf(id);
      const p = a ? demo.photos[a].find((ph) => ph.id === id) : undefined;
      if (!a || !p || (!p.mine && album(a)?.role !== 'host')) continue;
      demo.photos[a] = demo.photos[a].filter((ph) => ph.id !== id);
      demo.trash.unshift({ ...p, albumId: a, deletedAt: iso(now()) });
      moved += 1;
    }
    if (!moved && ids.length) return { status: 403, data: { error: 'You can delete the photos you added; the host can delete any photo in their album.' } };
    return ok({ moved, skipped: ids.length - moved });
  }
  if (path === '/api/trash/restore' || path === '/api/trash/purge') {
    const these = binnedFor(b);
    demo.trash = demo.trash.filter((p) => !these.includes(p));
    if (path === '/api/trash/purge') return ok({ purged: these.length });
    for (const { albumId, ...p } of these) demo.photos[albumId] = [p, ...(demo.photos[albumId] ?? [])];
    return ok({ restored: these.length });
  }
  if (path === '/api/hidden') {
    const only = q.get('album');
    return ok({ photos: demo.hidden.flatMap((id) => {
      const a = albumOf(id);
      const p = a && demo.photos[a].find((ph) => ph.id === id);
      return p && a && (!only || only === a) ? [{ ...p, albumId: a, albumName: album(a)?.name ?? '', by: p.mine ? 'You' : p.by }] : [];
    }) });
  }

  // groups
  if (path === '/api/groups' && method === 'GET') return ok({ groups: demo.groups, invites: [] });
  if (path === '/api/groups' && method === 'POST') {
    const g: Group = { id: `demo-g${now()}`, name: String(b.name ?? 'New group'), role: 'owner', inviteCode: code(),
      members: [{ id: demo.user.id, name: demo.user.name, role: 'owner', you: true, since: iso(now()) }] };
    demo.groups.push(g);
    return ok({ group: g });
  }
  if (path === '/api/groups/join') return ok({ group: demo.groups[0] });
  if ((x = m(/^\/api\/groups\/preview\/(.+)$/))) return ok({ group: { ...demo.groups[0], memberCount: demo.groups[0].members.length, ownerName: demo.user.name } });
  if ((x = m(/^\/api\/groups\/([^/]+)\/invite-link$/))) return ok({ code: 'GRP5512', url: 'https://momento.hexarch.org/g/GRP5512' });
  if ((x = m(/^\/api\/groups\/([^/]+)$/))) {
    const g = demo.groups.find((gr) => gr.id === x![1]);
    if (!g) return missing();
    if (method === 'PATCH') { g.name = String(b.name ?? g.name); return ok({ group: g }); }
    if (method === 'DELETE') { demo.groups = demo.groups.filter((gr) => gr !== g); return ok(); }
    return ok({ group: g });
  }
  if (path.startsWith('/api/groups/')) return ok();

  // events
  if (path === '/api/events/nearby') {
    const a = demo.albums[0];
    return ok({ events: [{ ...a, id: 'demo-public', name: 'Night Market', hostName: 'City Events', visibility: 'public', distanceM: 450, inside: true, joined: false }] });
  }
  if (path === '/api/events/requests') return ok({ requests: [{ name: 'Night Market', status: 'pending' }] });
  if ((x = m(/^\/api\/events\/([^/]+)\/join$/))) return ok({ already: false, album: album(x[1]) ?? demo.albums[0] });
  if ((x = m(/^\/api\/events\/([^/]+)\/requests\/([^/]+)$/))) {
    const a = album(x[1]), who = x[2];
    if (!a?.requests?.some((r) => r.user === who)) return { status: 404, data: { error: 'This request is no longer pending.' } };
    a.requests = a.requests.filter((r) => r.user !== who);
    return ok();
  }
  if (path.startsWith('/api/events/')) return ok();

  // reviews
  if (path === '/api/reviews' && method === 'GET') return ok({ mine: null });
  if (path === '/api/reviews') return ok({ review: { id: 'demo-review', rating: Number(b.rating ?? 5), scores: b.scores, body: b.body, createdAt: iso(now()) } });
  if (path.startsWith('/api/reviews/')) return ok();

  // notifications
  if (path === '/api/notifications') return ok({ notifications: demo.notifications, unread: demo.notifications.filter((n) => !n.read).length, more: false });
  if (path === '/api/notifications/unread') return ok({ unread: demo.notifications.filter((n) => !n.read).length });
  if (path === '/api/notifications/read') {
    const ids = b.ids as string[] | undefined;
    for (const n of demo.notifications) if (b.all || ids?.includes(n.id) || (b.album && n.albumId === b.album)) n.read = true;
    return ok({ unread: demo.notifications.filter((n) => !n.read).length });
  }
  if (path === '/api/notifications/clear') { demo.notifications = []; return ok(); }

  if (path === '/api/support') return ok();
  return method === 'GET' ? missing() : ok();
}

/**
 * Venues for the Create page's search when the real place search (Photon, not Momento) can't be reached in dev mode:
 * the ones whose name or address has every word typed
 */
const PLACES: Place[] = [
  { name: 'Sky Bar', address: '12 Collins Street, Melbourne, Victoria, Australia', lat: -37.8136, lng: 144.9631, placeId: 'demo:skybar' },
  { name: 'Federation Square', address: 'Swanston Street, Melbourne, Victoria, Australia', lat: -37.818, lng: 144.9691, placeId: 'demo:fedsquare' },
  { name: 'Queen Victoria Market', address: 'Queen Street, Melbourne, Victoria, Australia', lat: -37.8076, lng: 144.9568, placeId: 'demo:qvm' },
  { name: 'St Kilda Beach', address: 'Jacka Boulevard, St Kilda, Victoria, Australia', lat: -37.8679, lng: 144.9740, placeId: 'demo:stkilda' },
  { name: 'Time Out Market Lisboa', address: 'Avenida 24 de Julho, Cais do Sodré, Lisbon, Portugal', lat: 38.7071, lng: -9.1459, placeId: 'demo:timeout' },
];
export function demoPlaces(query: string): Place[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return PLACES.filter((p) => words.every((w) => `${p.name} ${p.address}`.toLowerCase().includes(w)));
}
