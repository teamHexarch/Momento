// Dev preview: sample data for every page, with no server running. Local only.
// ?dev on any page turns it on (it stays on), ?dev=off turns it off, ?dev=reset starts the sample data again.
// Loaded by assets/api.js. Not published (see .github/workflows/pages.yml).
(() => {
  const KEY = 'momento-dev-state';
  const DAY = 864e5;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const iso = (offset) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
  const day = (ms) => new Date(ms).toISOString().slice(0, 10);
  const NAMES = ['Maya', 'Sam', 'Jon', 'Lena', 'Ruby'];   // guests (Priya, the sample account, is "You")

  // The same rules as the server's lifecycle(): upcoming, live, wrapping (30 days), kept
  function lifecycle(date) {
    const now = Date.now(), today = day(now);
    const closes = day(Date.parse(`${date}T00:00:00Z`) + 30 * DAY);
    const status = date > day(now + DAY) ? 'upcoming' : date >= day(now - 2 * DAY) ? 'live' : today <= closes ? 'wrapping' : 'kept';
    return { status, closes, open: status !== 'kept' };
  }
  // The same rules as the server's albumLifecycle(): albums with event times take photos from
  // uploadLeadMin before the start until the end, then they're kept
  function albumLifecycle(a) {
    if (a.groupId && !a.eventUploadWindow) return { status: 'live', open: true, anytimeUploads: true };
    if (!a.startsAt || !a.endsAt) return lifecycle(a.date);
    const now = Date.now();
    const opensAt = Date.parse(a.startsAt) - (a.uploadLeadMin || 0) * 60000, endsAt = Date.parse(a.endsAt);
    const status = now < opensAt ? 'upcoming' : now <= endsAt ? 'live' : 'kept';
    return { status, closes: day(endsAt), open: status === 'live', opensAt: new Date(opensAt).toISOString() };
  }
  const at = (ms) => new Date(ms).toISOString();
  const localAt = (dayOffset, hhmm) => new Date(`${iso(dayOffset)}T${hhmm}`).toISOString();

  // Imaad's own test album: always on today and taking photos, already holding 18 photos
  const imaadsTimes = () => ({ date: iso(0), startsAt: at(Date.now() - 2 * 3600000), endsAt: at(Date.now() + 6 * 3600000) });
  const imaadsAlbum = () => ({ id: 'a7', name: 'Imaad’s 18th', place: '13 Gardiner Road', role: 'host', code: 'M18-IMAD', photos: 18, mine: 6, guests: 9, waiting: 2, hostName: 'Priya Shah',
    ...imaadsTimes(), uploadLeadMin: 30,
    // Two guests who couldn't check in at the venue, waiting for the host
    requests: [{ user: 'u-dev-1', name: 'Leila Haddad', status: 'pending' }, { user: 'u-dev-2', name: 'Tom Okafor', status: 'pending' }],
    zone: { lat: -37.8355756, lng: 145.0347419, radiusM: 1000 }, venue: { address: '13 Gardiner Road, Hawthorn, Melbourne, Australia', placeId: '' } });

  // A public album you host, with some joins and photo bursts for the host's activity tab. Always live, like Imaad's.
  // Each activity row is { id, type: 'joined'|'left'|'photos', people: [first three], n, at }: for joins n is how many
  // people, for photos it is how many photos (one uploader per row). Rows newer than activitySeenAt are unread.
  const minsAgo = (m) => new Date(Date.now() - m * 60000).toISOString();
  const publicTimes = () => ({ date: iso(0), startsAt: at(Date.now() - 3 * 3600000), endsAt: at(Date.now() + 5 * 3600000) });
  const whoIs = (id, name) => ({ id, name, avatarUrl: '' });
  const publicAlbum = () => ({ id: 'a8', name: 'Sunset Rooftop Social', place: 'Rooftop Gardens, Fitzroy', role: 'host', code: 'S5R-21QT', visibility: 'public', photos: 14, mine: 5, guests: 23, waiting: 0, hostName: 'Priya Shah',
    ...publicTimes(), uploadLeadMin: 30,
    zone: { lat: -37.7998, lng: 144.9780, radiusM: 1000 }, venue: { address: 'Rooftop Gardens, Fitzroy, Melbourne, Australia', placeId: '' },
    activitySeenAt: minsAgo(90),
    activity: [
      { id: 'x1', type: 'joined', people: [whoIs('u-leila', 'Leila Haddad')], n: 1, at: minsAgo(3) },
      { id: 'x2', type: 'joined', people: [whoIs('u-tom', 'Tom Okafor'), whoIs('u-noor', 'Noor Aziz'), whoIs('u-theo', 'Theo Marsh')], n: 5, at: minsAgo(22) },
      { id: 'x3', type: 'photos', people: [whoIs('u-sam', 'Sam Reid')], n: 8, at: minsAgo(41) },
      { id: 'x4', type: 'left', people: [whoIs('u-ben', 'Ben Cole')], n: 1, at: minsAgo(66) },
      { id: 'x5', type: 'joined', people: [whoIs('u-lena', 'Lena Park')], n: 1, at: minsAgo(150) },
      { id: 'x6', type: 'photos', people: [whoIs('u-ruby', 'Ruby Shah')], n: 12, at: minsAgo(310) },
      { id: 'x7', type: 'joined', people: [whoIs('u-jon', 'Jon Park'), whoIs('u-isla', 'Isla Grey')], n: 2, at: minsAgo(1500) },
    ] });

  const seed = () => ({
    signedIn: true,
    seq: 10,
    user: { id: 'dev-user', name: 'Priya Shah', email: 'priya@example.com', avatarUrl: '', emailVerified: true, verificationResendAt: null, plan: 'free', hasPassword: true, providers: [], notify: { photos: true, closing: true, recap: false, activity: true } },
    seededA7: 2,
    seededActivity: 1,
    albums: [
      imaadsAlbum(),
      publicAlbum(),
      { id: 'a1', name: 'Maya’s 30th', date: iso(0), place: 'Rooftop, Shoreditch', role: 'host', code: 'K7Q-48DM', photos: 24, mine: 9, guests: 12, waiting: 3, hostName: 'Priya Shah',
        startsAt: at(Date.now() - 2 * 3600000), endsAt: at(Date.now() + 4 * 3600000), uploadLeadMin: 60,
        zone: { lat: 51.5246, lng: -0.0786, radiusM: 1000 }, venue: { address: 'Rooftop, Shoreditch, London', placeId: '' } },
      { id: 'a2', name: 'Amira & Joel’s wedding', date: iso(-26), place: 'Kew Gardens', role: 'guest', photos: 212, mine: 31, guests: 86, hostName: 'Amira' },
      { id: 'a3', name: 'Summer BBQ', date: iso(12), place: 'Victoria Park', role: 'host', code: 'B4T-92HX', photos: 0, mine: 0, guests: 1, waiting: 0, hostName: 'Priya Shah',
        startsAt: localAt(12, '13:00'), endsAt: localAt(12, '19:00'), uploadLeadMin: 0,
        zone: { lat: 51.5362, lng: -0.0388, radiusM: 1000 }, venue: { address: 'Victoria Park, London', placeId: '' } },
      { id: 'a4', name: 'Team offsite', date: iso(-9), place: 'Brighton', role: 'host', code: 'T8R-55WN', photos: 148, mine: 40, guests: 21, waiting: 0, hostName: 'Priya Shah' },
      { id: 'a5', name: 'Ruby’s graduation', date: iso(-75), place: 'Manchester', role: 'guest', photos: 96, mine: 12, guests: 34, hostName: 'Ruby' },
      { id: 'a6', name: 'New Year’s Eve', date: iso(-330), place: 'Edinburgh', role: 'host', code: 'N3Y-10EV', photos: 389, mine: 120, guests: 58, waiting: 0, hostName: 'Priya Shah' },
    ],
    invites: [{ id: 'i1', code: 'J2M-7QPC', name: 'Hannah’s housewarming', date: iso(5), place: 'Leeds', by: 'Hannah' },
      // Checks location on entry, at a venue far away: joining from here asks the host
      { id: 'i2', code: 'SYD-4RBR', name: 'Harbour launch party', date: iso(0), place: 'Sydney Opera House', by: 'Marcus',
        zone: { lat: -33.8568, lng: 151.2153, radiusM: 1000 } }],
  });

  const q = new URLSearchParams(location.search).get('dev');
  let state = null;
  try { if (q === 'reset') localStorage.removeItem(KEY); state = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
  state = state || seed();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} };
  // Browsers already using the preview get the newest version of the album once, keeping their other changes
  if (state.seededA7 !== 2) { state.seededA7 = 2; state.albums = [imaadsAlbum(), ...state.albums.filter((a) => a.id !== 'a7')]; save(); }
  // and it stays live whichever day it's opened
  { const a7 = state.albums.find((a) => a.id === 'a7'); if (a7) { Object.assign(a7, imaadsTimes()); save(); } }
  // The public album with an activity tab arrives once for browsers already using the preview, and stays live too
  if (!state.seededActivity) { state.seededActivity = 1; if (!state.albums.some((a) => a.id === 'a8')) state.albums.splice(1, 0, publicAlbum()); state.user.notify = { activity: true, ...state.user.notify }; save(); }
  { const a8 = state.albums.find((a) => a.id === 'a8'); if (a8) { Object.assign(a8, publicTimes()); save(); } }
  // Friend groups (added after the rest, so browsers already using the preview get them once)
  const seedGroups = () => {
    const you = { id: 'dev-user', name: 'You', avatarUrl: '', role: 'member', you: true, since: new Date(Date.now() - 40 * DAY).toISOString() };
    const pal = (id, name, role = 'member', days = 30) => ({ id, name, avatarUrl: '', role, you: false, since: new Date(Date.now() - days * DAY).toISOString() });
    state.groups = [
      { id: 'g1', name: 'Uni friends', role: 'owner', members: [{ ...you, role: 'owner' }, pal('u-maya', 'Maya Okafor'), pal('u-sam', 'Sam Reid'), pal('u-jon', 'Jon Park', 'member', 12)],
        invites: [{ id: 'gi1', email: 'lena@example.com', by: 'You', canCancel: true, at: new Date().toISOString() }] },
      { id: 'g2', name: 'Shah family', role: 'member', members: [pal('u-ruby', 'Ruby Shah', 'owner', 90), you, pal('u-dev', 'Dev Shah', 'member', 60), pal('u-ana', 'Ana Shah', 'member', 50), pal('u-kit', 'Kit Shah', 'member', 20), pal('u-oli', 'Oli Shah', 'member', 9), pal('u-nia', 'Nia Shah', 'member', 3)], invites: [] },
    ];
    state.groupInvites = [{ id: 'gv1', group: { id: 'g3', name: 'Thursday book club' }, by: 'Hannah', members: 6, albums: 2, at: new Date().toISOString() }];
    for (const a of state.albums) { if (a.id === 'a1' || a.id === 'a4') a.groupId = 'g1'; if (a.id === 'a5') a.groupId = 'g2'; }
  };
  if (!state.seededGroups) { state.seededGroups = 1; seedGroups(); save(); }
  // Notifications inbox (added after the rest, so browsers already using the preview get them once).
  // Each is { id, type: 'photos'|'request'|'joined'|'invite'|'closing'|..., title, body?, url? or albumId?/groupId?,
  // photoIds? (photos: the ones that were added), at, read, actor? }. Here a photos one names its uploader as the sample
  // photos do ('Sam'); its photoIds and title are filled in from those photos when it's listed.
  if (state.seededInbox !== 4) {
    state.seededInbox = 4;
    state.notifications = [
      { id: 'n1', type: 'photos', uploader: 'Sam', albumId: 'a8', at: minsAgo(4), read: false, actor: whoIs('u-sam', 'Sam Reid') },
      { id: 'n2', type: 'request', title: 'Leila Haddad asked to join Imaad’s 18th', body: 'She couldn’t check in at the venue. Approve or decline her.', albumId: 'a7', at: minsAgo(18), read: false, actor: whoIs('u-dev-1', 'Leila Haddad') },
      { id: 'n6', type: 'request', title: 'Tom Okafor asked to join Imaad’s 18th', albumId: 'a7', at: minsAgo(25), read: true, actor: whoIs('u-dev-2', 'Tom Okafor') },
      { id: 'n3', type: 'invite', title: 'Hannah invited you to Thursday book club', body: '6 members · 2 albums', url: 'events.html#needs', at: minsAgo(95), read: false, actor: whoIs('u-hannah', 'Hannah Lee') },
      { id: 'n4', type: 'closing', title: 'Team offsite stops taking photos in 3 days', body: 'Add any last photos before it’s kept for good.', albumId: 'a4', at: minsAgo(60 * 26), read: true },
      { id: 'n5', type: 'photos', uploader: 'Ruby', albumId: 'a5', at: minsAgo(60 * 24 * 3), read: true, actor: whoIs('u-ruby', 'Ruby Shah') },
    ];
    save();
  }

  // ---- Photos and album shapes ----
  // The sample photos are the site's own pictures (assets/photos): an outside photo service is blocked by the page's policy, and
  // every blocked picture was an error in the browser's console
  const SAMPLE = [0, 64, 91, 177, 1005, 1011, 1012, 1015, 1025, 1027, 1035, 1040, 1043, 1047, 1050, 1054, 1058, 1060, 1062, 1068, 1074];
  const picsum = (n, w) => `/assets/photos/${SAMPLE[(n * 5) % SAMPLE.length]}-${w >= 400 ? 480 : w >= 200 ? 240 : 96}.webp`;
  const salt = (a) => [...a.id].reduce((t, c) => t + c.charCodeAt(0), 0);
  // Photos keep stable ids (album-p<index>); deleted ones are remembered per album and skipped
  const goneOf = (a) => new Set((state.removed || {})[a.id] || []);
  // Recently deleted: a deleted photo waits here for 30 days (state.trash[albumId] = [{ i, at }]) and can be
  // brought back. Moving one here already took it out of the album's counts, so a purge only has to forget it
  const KEEP_DAYS = 30;
  const purgeIndex = (a, i) => { state.removed = state.removed || {}; state.removed[a.id] = [...goneOf(a), i]; };
  const trashOf = (a) => {
    state.trash ||= {};
    const all = state.trash[a.id] || [], live = all.filter((t) => Date.now() - t.at < KEEP_DAYS * DAY);
    if (live.length !== all.length) { all.filter((t) => !live.includes(t)).forEach((t) => purgeIndex(a, t.i)); state.trash[a.id] = live; save(); }
    return live;
  };
  // Emoji reactions: one per person per photo (the same six as the album page)
  const RX = ['😍', '😂', '🔥', '👏', '🥹', '😮', '🎉', '🥳', '❤️', '🙌', '✨', '🤩'];
  const REACTORS = [...NAMES, 'Alex', 'Noor', 'Theo', 'Zara', 'Ben', 'Isla', 'Omar', 'Chloe', 'Dev', 'Hana', 'Leo', 'Mina', 'Rory', 'Tess', 'Yusuf'];
  const socialOf = (a, i, mine) => {
    const id = `${a.id}-p${i}`;
    if (state.social?.[id]) return { reactions: {}, reaction: null, ...state.social[id] };
    const n = salt(a) + i * 7, reactions = {};
    for (let k = 0; k < n % 4; k++) reactions[RX[(n + k * 2) % RX.length]] = 1 + ((n * 3 + k) % 6);
    return { likes: (n * 5) % 17 < 6 ? 0 : (n * 5) % 17, liked: false, reactions, reaction: null };
  };
  const saveSocial = (id, s) => { state.social ||= {}; state.social[id] = s; save(); };
  const photosOf = (a) => {
    const gone = goneOf(a), binned = new Set(trashOf(a).map((t) => t.i)), mineUpTo = a.mineBase ?? a.mine, total = a.photos + gone.size + binned.size, out = [];
    for (let i = 0; i < total && out.length < Math.min(a.photos, 60); i++) {
      if (gone.has(i) || binned.has(i)) continue;
      const mine = i < mineUpTo, n = salt(a) + i, so = socialOf(a, i, mine);
      // name and size (bytes): optional, for the album window's File name / Largest first sorting
      out.push({ id: `${a.id}-p${i}`, name: `IMG_${String(4200 + ((n * 37) % 900)).padStart(4, '0')}.${i % 7 === 3 ? 'HEIC' : 'JPG'}`, size: 1200000 + ((n * 7919) % 5200000), url: picsum(n, 1200, 750), thumbnailUrl: picsum(n, 600, 480), miniUrl: picsum(n, 320, 256), downloadUrl: picsum(n, 1200, 750),
        by: mine ? 'You' : NAMES[(i + 1) % NAMES.length], mine, at: new Date(Date.now() - i * 37 * 60000).toISOString(),
        likes: so.likes, liked: so.liked, bookmarked: so.bookmarked ?? !!so.liked, reactions: so.reactions, reaction: so.reaction,
        commentCount: state.comments?.[`${a.id}-p${i}`]?.length || 0 });
    }
    return out;
  };
  // Photos you've hidden from your own view ("Hidden by you"), per album, like the server's membership.hidden
  const hiddenOf = (a) => new Set((state.hidden || {})[a.id] || []);
  const visibleOf = (a) => { const h = hiddenOf(a); return photosOf(a).filter((p) => !h.has(p.id)); };
  const hiddenCount = (a) => { const h = hiddenOf(a); return photosOf(a).filter((p) => h.has(p.id)).length; };
  // ---- The album cover (same rules as the server: see COVER-API-NOTES.md) ----
  // A photo's score is its likes plus all its emoji reactions. While upcoming, the cover is the host's own
  // image (a.coverData) if they set one. From live on, the best-scoring photo takes over (newest wins a tie)
  // unless the host keeps their cover; with no likes or reactions yet it stays the host's, then the newest photo.
  const scoreOf = (p) => (p.likes || 0) + Object.values(p.reactions || {}).reduce((t, n) => t + n, 0);
  const hostCover = (a) => (a.coverData ? { url: a.coverData, thumbUrl: a.coverData, source: 'host' } : null);
  const coverOf = (a) => {
    const host = hostCover(a);
    if (host && (a.keepHostCover || albumLifecycle(a).status === 'upcoming')) return host;
    const photos = visibleOf(a);   // newest first, so a strict > keeps the newest on a tie
    const top = photos.reduce((best, p) => (scoreOf(p) >= 1 && (!best || scoreOf(p) > scoreOf(best)) ? p : best), null);
    const of = (p, source) => p && { url: p.url, thumbUrl: p.thumbnailUrl, source, photoId: p.id, score: scoreOf(p) };
    return of(top, 'top') || host || of(photos[0], 'latest') || null;
  };
  // People who aren't in the album (the join preview, the Events map) only ever see the host's cover
  const outsideCover = (a, member) => (member ? coverOf(a) : hostCover(a));
  // A few liked photos and two saved albums, so the Liked tab has something to show (once)
  if (!state.seededLikes) {
    state.seededLikes = 1;
    const likeSome = (albumId, picks) => {
      const a = state.albums.find((x) => x.id === albumId);
      if (!a) return;
      for (const [i, mins] of picks) {
        const s = socialOf(a, i);
        s.liked = true; s.likes = Math.max(1, s.likes + 1); s.likedAt = new Date(Date.now() - mins * 60000).toISOString();
        saveSocial(`${a.id}-p${i}`, s);
      }
    };
    likeSome('a2', [[3, 40], [11, 900], [20, 2900]]);
    likeSome('a1', [[2, 15], [7, 200]]);
    likeSome('a6', [[5, 5000], [30, 6400]]);
    for (const id of ['a2', 'a6']) { const a = state.albums.find((x) => x.id === id); if (a) a.saved = true; }
    save();
  }
  const groupOf = (a) => a.groupId && (state.groups || []).find((g) => g.id === a.groupId);
  // ---- Host activity on public albums (same rules as the server: see ACTIVITY-API-NOTES.md) ----
  // Joins and photo bursts close together fold into one row; the list keeps 30 days or 100 rows
  const MERGE_MS = 10 * 60000, ACTIVITY_KEEP = 100;
  const hasPulse = (a) => a.role === 'host' && a.visibility === 'public';
  const unreadOf = (a) => (hasPulse(a) && !a.muteActivity ? (a.activity || []).filter((x) => x.at > (a.activitySeenAt || '')).length : 0);
  function logActivity(a, type, person, n = 1) {
    const now = Date.now(), list = (a.activity ||= []), top = list[0];
    if (top && top.type === type && now - Date.parse(top.at) < MERGE_MS && (type !== 'photos' || top.people[0]?.id === person.id)) {
      if (type === 'photos') top.n += n;
      else { top.n += 1; if (top.people.length < 3 && !top.people.some((x) => x.id === person.id)) top.people.push(person); }
      top.at = new Date(now).toISOString();
    } else list.unshift({ id: 'x' + (++state.seq), type, people: [person], n, at: new Date(now).toISOString() });
    a.activity = list.filter((x) => now - Date.parse(x.at) < 30 * DAY).slice(0, ACTIVITY_KEEP);
    save();
  }
  const summary = (a) => ({
    id: a.id, name: a.name, date: a.date, place: a.place, saved: !!a.saved,
    venue: a.venue?.address || a.venue?.placeId ? a.venue : undefined,
    startsAt: a.startsAt || undefined, endsAt: a.endsAt || undefined,
    uploadLeadMin: a.startsAt ? a.uploadLeadMin || 0 : undefined,
    role: a.role, ...albumLifecycle(a), live: albumLifecycle(a).status === 'live',
    joiningOpen: a.joiningOpen ?? true, locationRequired: a.locationRequired ?? true,
    joinDeadline: a.joinDeadline, requests: a.requests || [],
    zone: a.zone?.radiusM ? a.zone : undefined, visibility: a.visibility || 'invite', ...(a.role === 'host' && a.visibility === 'public' && { approveGuests: a.approveGuests !== false }),
    code: a.role === 'host' ? a.code : undefined, photos: a.photos - hiddenCount(a), mine: a.mine, guests: a.guests, trashCount: a.role === 'host' ? trashOf(a).length : 0,
    pics: [...visibleOf(a)].sort((x, y) => scoreOf(y) - scoreOf(x)).slice(0, 12).map((p) => p.thumbnailUrl), hostName: a.hostName, hostIsYou: a.role === 'host',
    cover: coverOf(a), hasHostCover: !!a.coverData, keepHostCover: !!a.keepHostCover,
    ...(groupOf(a) && { group: { id: a.groupId, name: groupOf(a).name }, anywhere: true }),
    ...(a.role === 'host' && { waiting: a.waiting || 0 }),
    ...(hasPulse(a) && { unread: unreadOf(a), muteActivity: !!a.muteActivity }),
  });
  const list = () => {
    const withPics = state.albums.filter((a) => a.photos);
    return {
      albums: state.albums.map(summary).sort((a, b) => b.date.localeCompare(a.date)),
      recent: withPics.slice(0, 2).flatMap((a, i) => visibleOf(a).slice(0, 6).map((p, k) => ({ albumId: a.id, photoId: p.id, url: p.thumbnailUrl, by: p.by, at: new Date(Date.now() - (i * 6 + k + 1) * 600000).toISOString() }))),
      feed: withPics.slice(0, 3).map((a, i) => ({ albumId: a.id, by: i === 0 ? 'You' : NAMES[i + 1], n: Math.min(a.photos, 7 + i * 5), pics: visibleOf(a).slice(0, 6).map((p) => p.thumbnailUrl), at: new Date(Date.now() - (i + 1) * 3 * 3600000).toISOString() })),
      invites: state.invites.map((i) => ({ ...i, at: new Date().toISOString() })),
      // For the badges on the Recently deleted button
      trashCount: state.albums.reduce((n, a) => n + (a.role === 'host' ? trashOf(a).length : 0), 0),
      hiddenCount: state.albums.reduce((n, a) => n + hiddenCount(a), 0),
    };
  };
  const newCode = () => { const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const p = () => c[Math.floor(Math.random() * c.length)]; return `${p()}${p()}${p()}-${p()}${p()}${p()}${p()}`; };
  const fail = (status, error, code) => ({ status, body: { error, code } });
  function distM(a, b) {
    const R = 6371000, rad = Math.PI / 180, dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  // An upcoming public event shows its host's cover on the Events map (browsers already using the preview get it once)
  const EVENT_COVER = '/assets/photos/1011-480.webp';
  if (!state.seededCovers) { state.seededCovers = 1; const e5 = (state.events || []).find((e) => e.id === 'e5'); if (e5) e5.coverData = EVENT_COVER; save(); }
  // The City Marathon lets anyone at the venue in; the other public events ask their host first
  const needsHost = (e) => e.id !== 'e1' && e.approveGuests !== false;
  // Five public events around a spot: two you're inside (so you can try joining), the rest a bit further
  function seedEvents(at) {
    const off = (n, e) => ({ lat: at.lat + n / 111320, lng: at.lng + e / (111320 * Math.cos(at.lat * Math.PI / 180)) });
    const H = 3600000, now = Date.now();
    const ev = (id, name, place, n, e, radiusM, startIn, hours, photos, guests, hostName) => {
      const z = off(n, e);
      return { id, name, place, date: day(now + startIn * H), startsAt: at_(now + startIn * H), endsAt: at_(now + (startIn + hours) * H), uploadLeadMin: 30,
        zone: { lat: z.lat, lng: z.lng, radiusM }, venue: { address: place, placeId: '' }, visibility: 'public', role: 'public', photos, mine: 0, guests, hostName };
    };
    const at_ = (ms) => new Date(ms).toISOString();
    return [
      ev('e1', 'City Marathon', 'Riverside start line', 300, -400, 3000, -2, 6, 64, 212, 'Run Club'),
      ev('e2', 'Jazz in the Park', 'Bandstand, Central Park', 900, 600, 1500, -1, 4, 27, 58, 'Lena'),
      ev('e3', 'Night Market', 'Old Warehouse Lane', -1500, 1800, 1000, -1.5, 5, 41, 130, 'Market Co.'),
      ev('e4', 'Open-air Cinema', 'Rooftop Gardens', 2500, 1200, 1500, 5, 3, 6, 34, 'Sam'),
      { ...ev('e5', 'Beach Clean-up', 'North Beach car park', -6000, -4000, 2000, 20, 3, 0, 18, 'Green Team'), coverData: EVENT_COVER },
    ];
  }

  // ---- The API ----
  function route(method, path, body, query) {
    // No reCAPTCHA key (so sign-up can't finish in dev mode; log in works), no Google, no Maps key
    if (path === '/api/config') return { body: { captcha: null, googleClientId: null, mapsApiKey: null } };
    if (path === '/api/auth/me') {
      if (method === 'GET') return { body: { user: state.signedIn ? state.user : null } };
      if (!state.signedIn) return fail(401, 'Log in to continue.');
      if (method === 'PATCH') {
        if (typeof body.name === 'string') state.user.name = body.name.trim();
        if (body.notify) Object.assign(state.user.notify, body.notify);
        save(); return { body: { user: state.user } };
      }
      if (method === 'DELETE') { state.signedIn = false; save(); return { body: { ok: true } }; }
    }
    // Download my data (Settings): everything the account holds, as one JSON object
    if (path === '/api/auth/me/export' && method === 'GET') {
      if (!state.signedIn) return fail(401, 'Log in to continue.');
      return { body: { exportedAt: new Date().toISOString(), user: state.user, consents: state.consents || [],
        albums: state.albums.map((a) => ({ id: a.id, name: a.name, role: a.role, photos: photosOf(a).map((p) => ({ id: p.id, url: p.url, by: p.by })) })) } };
    }
    // ---- Reviews of Momento (the Reviews page: private feedback for the team, all out of 5 stars; spec in BACKEND-NOTES-NEXT.md) ----
    // GET /api/reviews  ->  { mine }   (your own review or null; nobody sees anyone else's)
    // POST /api/reviews { rating, scores?: { join, upload, quality, find }, role?, body? }  (signed in; one per person,
    //   sending again replaces it)  ->  { review }
    // DELETE /api/reviews/:id  (your own)  ->  { ok }
    if (path === '/api/reviews' || path.startsWith('/api/reviews/')) {
      const PARTS = ['join', 'upload', 'quality', 'find'], ROLES = ['host', 'guest'];
      const isStar = (v) => Number.isInteger(v) && v >= 1 && v <= 5;
      // A review saved by the earlier checklist version of this preview: start again
      if (state.myReview && !state.myReview.scores) delete state.myReview;
      const shape = (r) => ({ id: r.id, rating: r.rating, scores: r.scores, role: r.role, body: r.body || undefined, createdAt: r.createdAt, updatedAt: r.updatedAt });
      if (path === '/api/reviews' && method === 'GET') return { body: { mine: state.signedIn && state.myReview ? shape(state.myReview) : null } };
      if (path === '/api/reviews' && method === 'POST') {
        if (!state.signedIn) return fail(401, 'Log in or sign up to write a review. It only takes a moment.', 'login-required');
        const rating = Number(body.rating), text = typeof body.body === 'string' ? body.body.trim() : '';
        if (!isStar(rating)) return fail(400, 'Choose from one to five stars.');
        if (text.length > 1500) return fail(400, 'Keep your comment under 1,500 characters.');
        const given = body.scores && typeof body.scores === 'object' ? body.scores : {};
        const scores = Object.fromEntries(PARTS.filter((p) => isStar(given[p])).map((p) => [p, given[p]]));
        const fields = { rating, scores, body: text, role: ROLES.includes(body.role) ? body.role : undefined };
        const had = !!state.myReview;
        state.myReview = had ? { ...state.myReview, ...fields, updatedAt: new Date().toISOString() } : { id: 'rv-' + Date.now().toString(36), ...fields, createdAt: new Date().toISOString() };
        save();
        return { status: had ? 200 : 201, body: { review: shape(state.myReview) } };
      }
      const del = /^\/api\/reviews\/([^/]+)$/.exec(path);
      if (del && method === 'DELETE') {
        if (!state.signedIn) return fail(401, 'Log in to continue.', 'login-required');
        if (!state.myReview || state.myReview.id !== decodeURIComponent(del[1])) return fail(404, 'That review has already been deleted.');
        delete state.myReview; save();
        return { body: { ok: true } };
      }
    }
    // The support form: checked like the server does, then "sent" (nothing leaves this preview)
    if (path === '/api/support' && method === 'POST') {
      if (!String(body.name || '').trim()) return fail(400, 'Enter your name so we know who to reply to.');
      if (String(body.message || '').trim().length < 10) return fail(400, 'Tell us a little more. A sentence or two is plenty.');
      return { status: 201, body: { ok: true } };
    }
    if (/^\/api\/auth\/(login|signup|google|apple)$/.test(path)) {
      // Sign-up records which Terms and Privacy Policy the person agreed to
      if (path === '/api/auth/signup') {
        if (!body.acceptTerms) return fail(400, 'Agree to the Terms and Privacy Policy to create an account.');
        (state.consents ||= []).push({ type: 'terms', version: body.termsVersion, at: new Date().toISOString() });
      }
      state.signedIn = true;
      if (body.name) state.user.name = body.name;
      if (body.email) state.user.email = body.email;
      save(); return { body: { user: state.user } };
    }
    if (path === '/api/auth/logout') { state.signedIn = false; save(); return { body: { ok: true } }; }
    // Email change (approve from the current inbox first) and the reset page. Preview the expired
    // states with ?email-approve=expired and ?reset=expired.
    if (path === '/api/auth/email' && method === 'POST') return { body: { ok: true, pendingEmail: String(body.email || ''), approveFrom: state.user.email } };
    if (path === '/api/auth/email/approve-info') {
      return query.get('token') === 'expired' ? fail(400, 'This link has expired or was already used.', 'invalid')
        : { body: { newEmail: 'new@example.com', email: `${state.user.email.slice(0, 1)}***@${state.user.email.split('@')[1]}` } };
    }
    if (path === '/api/auth/email/approve') return { body: { result: 'approved' } };
    if (path === '/api/auth/email/cancel') { state.signedIn = false; save(); return { body: { result: 'cancelled' } }; }
    if (path === '/api/auth/password/reset') {
      if (body.token === 'expired') return fail(400, 'This reset link has expired or was already used. Ask for a new one.');
      state.signedIn = true; save(); return { body: { user: state.user } };
    }
    if (path.startsWith('/api/auth/') || path === '/api/support') return { body: { ok: true, sent: true, retryAt: new Date(Date.now() + 60000).toISOString(), user: state.user } };
    // Like the real server: visitors can preview an album by its code and scan for events; anything else
    // asks them to log in (code 'login-required')
    const pv = /^\/api\/albums\/preview\/([^/]+)$/.exec(path);
    if (pv && method === 'GET') {
      const want = decodeURIComponent(pv[1]).toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (want.length !== 7) return fail(400, 'Codes are 7 letters and numbers, like K7Q-48DM.');
      const all = [...state.albums, ...(state.invites || []), ...(state.events || [])];
      const a = all.find((x) => String(x.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '') === want);
      if (!a) return fail(404, 'No album has that code. Check it against the host’s card.');
      return { body: { album: { code: a.code, name: a.name, date: a.date, place: a.place, hostName: a.hostName || a.by || 'The host', photos: a.photos || 0, guests: a.guests || 0,
        live: a.date ? albumLifecycle(a).status === 'live' : false, joining: { open: true }, cover: outsideCover(a, state.albums.includes(a)) }, signedIn: !!state.signedIn, member: state.albums.includes(a) } };
    }
    // Friend groups join by link or QR code (events.html?group=CODE). Visitors can preview one before logging in
    const GROUP_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const newGroupCode = () => Array.from({ length: 10 }, () => GROUP_ALPHABET[Math.floor(Math.random() * GROUP_ALPHABET.length)]).join('');
    const cleanCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    // A group someone else made, to try joining by its link: events.html?group=BOOKCLUB42
    const OPEN_GROUPS = [{ id: 'g3', name: 'Thursday book club', inviteCode: 'BOOKCLUB42', by: 'Hannah', members: 6, albums: 2 }];
    const groupByCode = (code) => {
      const want = cleanCode(code);
      const mine = (state.groups || []).find((g) => g.inviteCode && g.inviteCode === want);
      if (mine) return { mine, name: mine.name, id: mine.id, by: mine.members.find((m) => m.role === 'owner')?.name || 'Someone', members: mine.members.length, albums: state.albums.filter((a) => a.groupId === mine.id).length };
      const open = OPEN_GROUPS.find((g) => g.inviteCode === want);
      return open ? { open, name: open.name, id: open.id, by: open.by, members: open.members, albums: open.albums } : null;
    };
    const gp = /^\/api\/groups\/preview\/([^/]+)$/.exec(path);
    if (gp && method === 'GET') {
      const g = groupByCode(decodeURIComponent(gp[1]));
      if (!g) return fail(404, 'This group link no longer works. Ask for a new one.');
      return { body: { group: { id: g.id, name: g.name, by: g.by, members: g.members, albums: g.albums }, signedIn: !!state.signedIn, member: !!g.mine || (state.groups || []).some((x) => x.id === g.id) } };
    }
    if (!state.signedIn && !(path === '/api/events/nearby' && method === 'GET')) {
      const action = method === 'POST' && /join$/.test(path) ? 'join' : method === 'POST' && path === '/api/albums' ? 'create' : 'continue';
      return { status: 401, body: { error: 'Log in or sign up to continue.', code: 'login-required', action } };
    }

    // ---- Notifications inbox (assets/inbox.js) ----
    if (path === '/api/notifications' && method === 'GET') {
      // Photos ones point at the sample photos their uploader actually has in the album
      const fill = (n) => {
        const a = n.type === 'photos' && n.uploader && state.albums.find((x) => x.id === n.albumId);
        if (!a) return n;
        const ids = visibleOf(a).filter((p) => p.by === n.uploader).map((p) => p.id), k = ids.length;
        return { ...n, photoIds: ids, title: `${n.actor?.name || n.uploader} added ${k} ${k === 1 ? 'photo' : 'photos'} to ${a.name}` };
      };
      const list = (state.notifications || []).map(fill).sort((x, y) => Date.parse(y.at) - Date.parse(x.at));
      return { body: { notifications: list, unread: list.filter((n) => !n.read).length } };
    }
    // Clear all: deletes every notification up to `before` (ISO time; all of them without it)
    if (path === '/api/notifications/clear' && method === 'POST') {
      const before = Date.parse(body.before || '') || Infinity, keep = (state.notifications || []).filter((n) => Date.parse(n.at) > before);
      const cleared = (state.notifications || []).length - keep.length;
      state.notifications = keep;
      save();
      return { body: { cleared, unread: keep.filter((n) => !n.read).length } };
    }
    if (path === '/api/notifications/read' && method === 'POST') {
      const ids = Array.isArray(body.ids) ? body.ids : null;
      (state.notifications || []).forEach((n) => { if (!ids || ids.includes(n.id)) n.read = true; });
      save();
      return { body: { unread: (state.notifications || []).filter((n) => !n.read).length } };
    }

    // ---- Groups ----
    const describeGroup = (g) => ({ ...g, inviteCode: g.inviteCode || ((g.inviteCode = newGroupCode()), save(), g.inviteCode), members: g.members.map((m) => (m.you ? { ...m, avatarUrl: state.user.avatarUrl || '' } : m)), albums: state.albums.filter((a) => a.groupId === g.id).map(summary) });
    const groupOut = () => ({ groups: (state.groups || []).map(describeGroup), invites: state.groupInvites || [] });
    // Leaving a group: albums you were in through it go, albums you host leave the group
    const dropGroup = (g) => {
      state.albums = state.albums.filter((a) => !(a.groupId === g.id && a.viaGroup));
      state.albums.forEach((a) => { if (a.groupId === g.id) delete a.groupId; });
      state.groups = state.groups.filter((x) => x !== g);
    };
    // Being added to someone else's group (by accepting an invite, or with its link): its people and two shared albums
    const joinedGroup = (id, name) => {
      const g = { id, name, role: 'member', invites: [],
        members: [{ id: 'u-hannah', name: 'Hannah Lee', avatarUrl: '', role: 'owner', you: false, since: new Date(Date.now() - 200 * DAY).toISOString() },
          ...['Tom Hale', 'Isla Grey', 'Raj Patel', 'Zoe Fox'].map((n, k) => ({ id: 'u-b' + k, name: n, avatarUrl: '', role: 'member', you: false, since: new Date(Date.now() - (100 - k * 20) * DAY).toISOString() })),
          { id: 'dev-user', name: 'You', avatarUrl: '', role: 'member', you: true, since: new Date().toISOString() }] };
      (state.groups ||= []).unshift(g);
      state.albums.push(
        { id: 'a' + (++state.seq), name: 'Book swap picnic', date: iso(-14), place: 'Regent’s Park', role: 'guest', photos: 32, mine: 0, guests: 6, hostName: 'Hannah', groupId: g.id, viaGroup: true },
        { id: 'a' + (++state.seq), name: 'Author talk night', date: iso(-60), place: 'Daunt Books', role: 'guest', photos: 14, mine: 0, guests: 5, hostName: 'Tom', groupId: g.id, viaGroup: true });
      return g;
    };
    if (path === '/api/groups' && method === 'GET') return { body: groupOut() };
    if (path === '/api/groups' && method === 'POST') {
      const name = String(body.name || '').trim();
      if (!name) return fail(400, 'Give the group a name.');
      if (window.momentoGroupNameProblem(name)) return fail(400, window.momentoGroupNameProblem(name));
      const g = { id: 'g' + (++state.seq), name, role: 'owner', members: [{ id: 'dev-user', name: 'You', avatarUrl: '', role: 'owner', you: true, since: new Date().toISOString() }], invites: [] };
      (state.groups ||= []).unshift(g); save();
      return { status: 201, body: { group: describeGroup(g) } };
    }
    const gi = /^\/api\/groups\/invites\/([^/]+)\/(accept|decline)$/.exec(path);
    if (gi && method === 'POST') {
      const inv = (state.groupInvites || []).find((i) => i.id === gi[1]);
      if (!inv) return fail(404, 'That invite has expired or was taken back.');
      state.groupInvites = state.groupInvites.filter((i) => i !== inv);
      if (gi[2] === 'decline') { save(); return { body: { ok: true } }; }
      const g = joinedGroup(inv.group.id, inv.group.name);
      save();
      return { body: { group: describeGroup(g) } };
    }
    if (path === '/api/groups/join' && method === 'POST') {
      const g = groupByCode(body.code);
      if (!g) return fail(404, 'This group link no longer works. Ask for a new one.');
      const already = (state.groups || []).find((x) => x.id === g.id);
      if (already) return { body: { already: true, group: describeGroup(already) } };
      const made = joinedGroup(g.id, g.name); save();
      return { status: 201, body: { already: false, group: describeGroup(made) } };
    }
    const gl = /^\/api\/groups\/([^/]+)\/invite-link$/.exec(path);
    if (gl && method === 'POST') {
      const g = (state.groups || []).find((x) => x.id === gl[1]);
      if (!g) return fail(404, 'Group not found.');
      if (g.role !== 'owner') return fail(403, 'Only the person who made the group can do that.');
      g.inviteCode = newGroupCode(); save();
      return { body: { group: describeGroup(g) } };
    }
    const gm = /^\/api\/groups\/([^/]+)(?:\/(invites|members|removed)(?:\/([^/]+))?)?$/.exec(path);
    const grp = gm && (state.groups || []).find((g) => g.id === gm[1]);
    if (gm && !grp) return fail(404, 'Group not found.');
    if (gm && !gm[2]) {
      if (method === 'GET') return { body: { group: describeGroup(grp) } };
      if (grp.role !== 'owner') return fail(403, 'Only the person who made the group can do that.');
      if (method === 'PATCH') { const n = String(body.name || '').trim(); if (!n) return fail(400, 'Give the group a name.'); grp.name = n; save(); return { body: { group: describeGroup(grp) } }; }
      if (method === 'DELETE') { dropGroup(grp); save(); return { body: { ok: true } }; }
    }
    if (gm && gm[2] === 'invites' && method === 'POST') {
      const email = String(body.email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail(400, 'Enter an email address like name@example.com.');
      if (email === state.user.email) return fail(400, 'That’s your own address.');
      grp.invites = grp.invites.filter((i) => i.email !== email);
      grp.invites.unshift({ id: 'gi' + (++state.seq), email, by: 'You', canCancel: true, at: new Date().toISOString() }); save();
      return { status: 201, body: { group: describeGroup(grp) } };
    }
    if (gm && gm[2] === 'invites' && gm[3] && method === 'DELETE') { grp.invites = grp.invites.filter((i) => i.id !== gm[3]); save(); return { body: { ok: true } }; }
    if (gm && gm[2] === 'members' && gm[3] && method === 'DELETE') {
      if (gm[3] === 'me' || gm[3] === 'dev-user') {
        if (grp.role === 'owner') return fail(400, 'You made this group. Delete it instead, or ask someone else to make a new one.');
        dropGroup(grp); save(); return { body: { ok: true } };
      }
      if (grp.role !== 'owner') return fail(403, 'Only the person who made the group can remove people.');
      const gone = grp.members.find((x) => x.id === gm[3]);
      if (!gone) return fail(404, 'They’re not in this group.');
      grp.members = grp.members.filter((x) => x !== gone);
      (grp.removed ||= []).push({ id: gone.id, name: gone.name, avatarUrl: gone.avatarUrl || '' });
      grp.inviteCode = newGroupCode(); save();
      return { body: { group: describeGroup(grp) } };
    }
    if (gm && gm[2] === 'removed' && gm[3] && method === 'DELETE') {
      if (grp.role !== 'owner') return fail(403, 'Only the person who made the group can do that.');
      grp.removed = (grp.removed || []).filter((x) => x.id !== gm[3]); save();
      return { body: { group: describeGroup(grp) } };
    }

    if (path === '/api/events/requests') return { body: { requests: state.eventRequests || [] } };
    // A host letting a waiting guest in, or turning them away
    const review = /^\/api\/events\/([^/]+)\/requests\/([^/]+)$/.exec(path);
    if (review && method === 'POST') {
      const album = state.albums.find(a => a.id === review[1] && a.role === 'host');
      const r = album && (album.requests || []).find(x => x.user === decodeURIComponent(review[2]) && x.status === 'pending');
      if (!r) return fail(404, 'This request is no longer pending.');
      if (typeof body.approve !== 'boolean') return fail(400, 'Choose approve or decline.');
      if (body.approve) { album.requests = album.requests.filter(x => x !== r); album.guests = (album.guests || 0) + 1; }
      else r.status = 'declined';
      save(); return { body: { ok: true } };
    }
    // A host's rules for who gets in
    const control = /^\/api\/events\/([^/]+)\/policy$/.exec(path);
    if (control) {
      const album = state.albums.find(a => a.id === control[1]);
      if (!album) return fail(404, 'Album not found.');
      if (album.role !== 'host') return fail(404, 'Event not found.');
      for (const key of ['joiningOpen','locationRequired','joinDeadline','approveGuests']) {
        if (key in body) album[key] = body[key];
      }
      save(); return { body: { ok: true } };
    }
    if (path === '/api/events/nearby' && method === 'GET') {
      const at = { lat: Number(query?.get('lat')), lng: Number(query?.get('lng')) };
      if (!Number.isFinite(at.lat) || !Number.isFinite(at.lng)) return fail(400, 'Your location is needed to find events near you.');
      // Like the server: radius in metres (100 m to 100 km), or the older km
      const want = Number(query?.get('radius')) || (Number(query?.get('km')) || 1) * 1000;
      const radiusM = Math.min(Math.max(want, 100), 100000);
      const DIRS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
      const bearing = (to) => { const r = Math.PI / 180, dl = (to.lng - at.lng) * r; return (Math.atan2(Math.sin(dl) * Math.cos(to.lat * r), Math.cos(at.lat * r) * Math.sin(to.lat * r) - Math.sin(at.lat * r) * Math.cos(to.lat * r) * Math.cos(dl)) / r + 360) % 360; };
      if (!state.events) { state.events = seedEvents(at); save(); }
      const mineIds = new Set(state.albums.map((a) => a.id));
      const pool = [...state.events.filter((e) => !mineIds.has(e.id)), ...state.albums.filter((a) => a.visibility === 'public' && a.zone?.radiusM)];
      const events = pool.map((e) => {
        // Like the server: people who aren't in it see roughly where it is, and no address
        const mine = mineIds.has(e.id), step = .005, y = Math.round(e.zone.lat / step) * step, w = step / Math.max(.05, Math.cos(y * Math.PI / 180));
        const zone = mine ? e.zone : { ...e.zone, lat: +y.toFixed(5), lng: +(Math.round(e.zone.lng / w) * w).toFixed(5) };
        e = { ...e, zone, venue: mine ? e.venue : undefined };
        const d = Math.round(distM(at, e.zone)), life = albumLifecycle(e);
        return { id: e.id, name: e.name, date: e.date, place: e.place, venue: e.venue, approx: mine ? undefined : true, approval: needsHost(e), startsAt: e.startsAt, endsAt: e.endsAt, status: life.status, live: life.status === 'live', opensAt: life.opensAt,
          zone: e.zone, distanceM: d, inside: d <= e.zone.radiusM + (mine ? 0 : 400), inScan: d <= radiusM, bearing: Math.round(bearing(e.zone)), direction: d < 30 ? 'here' : DIRS[Math.round(bearing(e.zone) / 45) % 8], photos: e.photos, pics: mineIds.has(e.id) ? visibleOf(e).slice(0, 9).map(p => p.thumbnailUrl) : [],
          cover: outsideCover(e, mineIds.has(e.id)), guests: e.guests, hostName: e.hostName, joined: mineIds.has(e.id) };
      }).filter((e) => (e.distanceM <= radiusM || e.inside) && e.status !== 'kept').sort((x, y) => (y.live - x.live) || (x.distanceM - y.distanceM));
      return { body: { events, scan: { lat: at.lat, lng: at.lng, radiusM, count: events.filter((e) => e.inScan).length } } };
    }
    const em = /^\/api\/events\/([^/]+)\/join$/.exec(path);
    if (em && method === 'POST') {
      const e = (state.events || []).find((x) => x.id === em[1]) || state.albums.find((x) => x.id === em[1] && x.visibility === 'public');
      if (!e) return fail(404, 'Event not found.');
      if (state.albums.some((x) => x.id === e.id)) return { body: { already: true, id: e.id } };
      // Like the server: the host lets each person in, unless they turned that off. Then being inside the zone is enough
      if (!needsHost(e) && body.location === undefined) return fail(409, 'Check your location to join.', 'check-location');
      if (needsHost(e) || !body.location || distM(body.location, e.zone) > e.zone.radiusM + Math.min(200, body.location.accuracy || 0)) {
        state.eventRequests ||= [];
        if (!state.eventRequests.some((r) => r.id === e.id)) state.eventRequests.push({ id: e.id, name: e.name, status: 'pending' });
        save(); return { status: 202, body: { pending: true, id: e.id } };
      }
      // (the real server also adds a "joined" row to the host's activity here)
      state.albums.unshift({ ...e, role: 'guest', mine: 0, waiting: 0, guests: e.guests + 1 }); save();
      return { status: 201, body: { already: false, id: e.id } };
    }
    if (path === '/api/albums' && method === 'GET') return { body: list() };
    // Saving an album (a bookmark, kept per person), and every photo you've hearted, newest first
    const sv = /^\/api\/albums\/([^/]+)\/save$/.exec(path);
    if (sv && method === 'POST') {
      const a = state.albums.find((x) => x.id === sv[1]);
      if (!a) return fail(404, 'Album not found.');
      a.saved = body.saved !== false; save();
      return { body: { saved: a.saved } };
    }
    // Photo bookmarks: private to you (they replaced likes). Photos liked before bookmarks existed count as bookmarked
    if (path === '/api/photos/bookmarked' && method === 'GET') {
      const photos = [];
      for (const [pid, s] of Object.entries(state.social || {})) {
        if (!(s.bookmarked ?? s.liked)) continue;
        const m = /^(.+)-p(\d+)$/.exec(pid);
        const a = m && state.albums.find((x) => x.id === m[1]);
        if (!a || goneOf(a).has(Number(m[2]))) continue;
        const p = photosOf(a).find((x) => x.id === pid);
        if (p) photos.push({ id: p.id, albumId: a.id, albumName: a.name, url: p.url, thumbnailUrl: p.thumbnailUrl, by: p.by, bookmarkedAt: s.bookmarkedAt || s.likedAt || '' });
      }
      photos.sort((x, y) => String(y.bookmarkedAt).localeCompare(String(x.bookmarkedAt)));
      return { body: { photos } };
    }
    if (path === '/api/photos/liked' && method === 'GET') {
      const photos = [];
      for (const [pid, s] of Object.entries(state.social || {})) {
        if (!s.liked) continue;
        const m = /^(.+)-p(\d+)$/.exec(pid);
        const a = m && state.albums.find((x) => x.id === m[1]);
        if (!a || goneOf(a).has(Number(m[2]))) continue;
        const p = photosOf(a).find((x) => x.id === pid);
        if (p) photos.push({ id: p.id, albumId: a.id, albumName: a.name, url: p.url, thumbnailUrl: p.thumbnailUrl, by: p.by, likedAt: s.likedAt || '' });
      }
      photos.sort((x, y) => String(y.likedAt).localeCompare(String(x.likedAt)));
      return { body: { photos } };
    }
    // Comments on a photo (like the server's: up to 50 characters, 50 per photo; yours or, as host, any can be deleted)
    const cm = /^\/api\/photos\/(.+)-p(\d+)\/comments(?:\/([^/]+))?$/.exec(path);
    if (cm) {
      const a = state.albums.find((x) => x.id === cm[1]), pid = `${cm[1]}-p${cm[2]}`;
      if (!a || goneOf(a).has(Number(cm[2]))) return fail(404, 'Photo not found.');
      state.comments ||= {};
      const list = state.comments[pid] ||= [];
      const view = (c) => ({ id: c.id, text: c.text, by: c.mine ? 'You' : c.by, mine: !!c.mine, at: c.at, canDelete: !!c.mine || a.role === 'host' });
      if (!cm[3] && method === 'GET') return { body: { comments: list.map(view), count: list.length, max: 50, allowComments: a.allowComments !== false, maxLength: 200 } };
      if (!cm[3] && method === 'POST') {
        if (a.allowComments === false) return fail(403, 'The host has turned comments off for this album.', 'COMMENTS_OFF');
        const text = String(body.text ?? '').replace(/[ \t]+/g, ' ').trim();
        if (!text) return fail(400, 'Your comment can\u2019t be empty.', 'TEXT_EMPTY');
        if ([...text].length > 50) return fail(400, 'Your comment can be up to 50 characters.', 'TEXT_TOO_LONG');
        if (list.length >= 50) return fail(409, 'This photo already has 50 comments.', 'COMMENT_LIMIT');
        const c = { id: 'c' + (++state.seq), text, by: state.user.name, mine: true, at: new Date().toISOString() };
        list.push(c); save();
        return { status: 201, body: { comment: view(c), commentCount: list.length } };
      }
      if (cm[3] && method === 'DELETE') {
        const k = list.findIndex((c) => c.id === cm[3]);
        if (k < 0) return fail(404, 'Comment not found.', 'COMMENT_NOT_FOUND');
        if (!list[k].mine && a.role !== 'host') return fail(403, 'You can delete your own comments; the host can delete any.', 'COMMENT_NOT_YOURS');
        list.splice(k, 1); save();
        return { body: { ok: true, commentCount: list.length } };
      }
    }
    // Deleting a photo: the host can take down any photo in their album, a guest only their own
    const sm = /^\/api\/photos\/(.+)-p(\d+)\/(like|likes|reaction|reactions|bookmark)$/.exec(path);
    if (sm) {
      const a = state.albums.find((x) => x.id === sm[1]), i = Number(sm[2]), pid = `${sm[1]}-p${sm[2]}`;
      if (!a || goneOf(a).has(i)) return fail(404, 'Photo not found.');
      const s = structuredClone(socialOf(a, i));
      if (sm[3] === 'likes' && method === 'GET') {
        const people = Array.from({ length: s.likes }, (_, n) => {
          const mine = s.liked && n === 0;
          return { mine, by: mine ? 'You' : REACTORS[(i + n) % REACTORS.length] };
        });
        return { body: { people } };
      }
      if (sm[3] === 'bookmark' && method === 'POST') {
        s.bookmarked = body.bookmarked !== false;
        if (s.bookmarked) s.bookmarkedAt = new Date().toISOString();
        saveSocial(pid, s);
        return { body: { bookmarked: s.bookmarked } };
      }
      if (sm[3] === 'like' && method === 'POST') {
        const want = body.liked !== false;
        if (want !== s.liked) { s.liked = want; s.likes = Math.max(0, s.likes + (want ? 1 : -1)); if (want) s.likedAt = new Date().toISOString(); saveSocial(pid, s); }
        return { body: { likes: s.likes, liked: s.liked } };
      }
      // Who reacted: one row per person (you included), each with the emoji they picked
      if (sm[3] === 'reactions' && method === 'GET') {
        const people = [], pool = [...REACTORS];
        let k = (salt(a) + i) % pool.length;
        for (const [emoji, n] of Object.entries(s.reactions)) {
          for (let c = n - (s.reaction === emoji ? 1 : 0); c > 0; c--) { people.push({ by: pool[k % pool.length], emoji, mine: false, avatarUrl: '', at: new Date(Date.now() - ((k * 47) % 3000 + 4) * 60000).toISOString() }); k++; }
        }
        if (s.reaction) people.unshift({ by: 'You', emoji: s.reaction, mine: true, avatarUrl: '', at: s.reactedAt || null });
        return { body: { people } };
      }
      // { emoji: '😍' } sets (or switches) your reaction, { emoji: null } takes it back
      if (sm[3] === 'reaction' && method === 'POST') {
        const want = body.emoji == null ? null : String(body.emoji);
        if (want && !(want.length <= 32 && [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(want)].length === 1 && /\p{Extended_Pictographic}|\p{Regional_Indicator}{2}|[0-9#*]️?⃣/u.test(want))) return fail(400, 'Pick one emoji to react with.');
        if (want) s.reactedAt = new Date().toISOString();
        if (s.reaction) { s.reactions[s.reaction] = Math.max(0, (s.reactions[s.reaction] || 1) - 1); if (!s.reactions[s.reaction]) delete s.reactions[s.reaction]; }
        if (want) s.reactions[want] = (s.reactions[want] || 0) + 1;
        s.reaction = want; delete s.comments; saveSocial(pid, s);
        return { body: { reactions: s.reactions, reaction: s.reaction } };
      }
    }
    // ---- Recently deleted: move photos in, bring them back, or delete them for good ----
    const whose = (id) => { const m = /^(.+)-p(\d+)$/.exec(String(id)); const a = m && state.albums.find((x) => x.id === m[1]); return a ? { a, i: Number(m[2]) } : null; };
    const binRow = (a, t) => {
      const n = salt(a) + t.i;
      return { id: `${a.id}-p${t.i}`, albumId: a.id, albumName: a.name, url: picsum(n, 1200, 750), thumbnailUrl: picsum(n, 600, 480), miniUrl: picsum(n, 320, 256), downloadUrl: picsum(n, 1200, 750),
        deletedAt: new Date(t.at).toISOString(), purgeAt: new Date(t.at + KEEP_DAYS * DAY).toISOString() };
    };
    if (path === '/api/trash' && method === 'GET') {
      const only = query?.get('album');
      const photos = state.albums.filter((a) => a.role === 'host' && (!only || a.id === only)).flatMap((a) => trashOf(a).map((t) => binRow(a, t)))
        .sort((x, y) => y.deletedAt.localeCompare(x.deletedAt));
      return { body: { photos } };
    }
    if (path === '/api/trash' && method === 'POST') {
      let moved = 0, skipped = 0;
      state.trash ||= {};
      for (const id of Array.isArray(body.photoIds) ? body.photoIds : []) {
        const w = whose(id);
        if (!w) { skipped++; continue; }
        const { a, i } = w, gone = goneOf(a), bin = trashOf(a), mineUpTo = a.mineBase ?? a.mine;
        if (gone.has(i) || bin.some((t) => t.i === i) || i >= a.photos + gone.size + bin.length) { skipped++; continue; }
        if (a.role !== 'host') { skipped++; continue; }   // only the host deletes photos
        a.mineBase = mineUpTo;
        if (i < mineUpTo) a.mine--;
        a.photos--;
        (state.trash[a.id] ||= []).push({ i, at: Date.now() });
        moved++;
      }
      save();
      if (!moved && skipped) return fail(403, 'Only the host of an album can delete its photos.');
      return { body: { moved, skipped } };
    }
    // Restore or purge: { photoIds: [...] } for some photos, or { all: true } (with an optional album) for the lot
    if ((path === '/api/trash/restore' || path === '/api/trash/purge') && method === 'POST') {
      const restoring = path.endsWith('restore');
      let count = 0;
      for (const a of state.albums) {
        if (a.role !== 'host' || (body.album && body.album !== a.id)) continue;   // only a host can recover or purge
        const bin = trashOf(a), mineUpTo = a.mineBase ?? a.mine;
        const pick = body.all === true ? bin : bin.filter((t) => (body.photoIds || []).includes(`${a.id}-p${t.i}`));
        for (const t of pick) {
          if (restoring) { a.photos++; if (t.i < mineUpTo) a.mine++; } else purgeIndex(a, t.i);
          count++;
        }
        state.trash[a.id] = bin.filter((t) => !pick.includes(t));
      }
      save();
      return { body: restoring ? { restored: count } : { purged: count } };
    }
    // The photos you've hidden from your own view, in every album (or one)
    if (path === '/api/hidden' && method === 'GET') {
      const only = query?.get('album');
      const photos = state.albums.filter((a) => !only || a.id === only).flatMap((a) => {
        const h = hiddenOf(a);
        return photosOf(a).filter((p) => h.has(p.id)).map((p) => ({ id: p.id, albumId: a.id, albumName: a.name, url: p.url, thumbnailUrl: p.thumbnailUrl, downloadUrl: p.downloadUrl, by: p.by }));
      });
      return { body: { photos } };
    }
    const pm = /^\/api\/photos\/(.+)-p(\d+)$/.exec(path);
    if (pm && method === 'DELETE') {
      const a = state.albums.find((x) => x.id === pm[1]), i = Number(pm[2]);
      if (!a) return fail(404, 'Photo not found.');
      const gone = goneOf(a), mineUpTo = a.mineBase ?? a.mine;
      if (gone.has(i) || i >= a.photos + gone.size + trashOf(a).length) return fail(404, 'Photo not found.');
      if (a.role !== 'host') return fail(403, 'Only the host of an album can remove its photos.');
      a.mineBase = mineUpTo;
      if (i < mineUpTo) a.mine--;
      a.photos--;
      state.removed = state.removed || {};
      state.removed[a.id] = [...gone, i];
      save();
      return { body: { ok: true } };
    }
    if (path === '/api/albums' && method === 'POST') {
      const name = String(body.name || '').trim();
      if (!name) return fail(400, 'Give the album a name.');
      const a = { id: 'a' + (++state.seq), name, date: body.date || iso(0), place: String(body.place || '').trim(), role: 'host', code: newCode(), photos: 0, mine: 0, guests: 1, waiting: 0, hostName: state.user.name };
      if (body.groupId && (state.groups || []).some((g) => g.id === body.groupId)) a.groupId = body.groupId;
      a.eventUploadWindow = !a.groupId || body.eventUploadWindow === true;
      // Event times, venue and zone, as assets/event.js sends them
      for (const k of ['startsAt', 'endsAt', 'uploadLeadMin', 'zone', 'venue', 'visibility', 'approveGuests']) if (body[k] != null) a[k] = body[k];
      state.albums.unshift(a); save();
      return { status: 201, body: { album: summary(a) } };
    }
    if (path === '/api/albums/join' && method === 'POST') {
      const code = String(body.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (code.length !== 7) return fail(400, 'Codes are 7 letters and numbers, like K7Q-48DM.');
      const mineAlready = state.albums.find((a) => a.code && a.code.replace('-', '') === code);
      if (mineAlready) return { body: { already: true, album: summary(mineAlready) } };
      const inv = state.invites.find((i) => i.code.replace('-', '') === code);
      if (!inv) return fail(404, 'No album has that code. Check it against the host’s card.');
      // Same rules as the server: inside the zone gets straight in; outside it, or with no
      // location, the request waits for the host
      if (inv.zone) {
        if (body.location === undefined) return fail(409, 'Check your location to join this event.', 'check-location');
        if (!body.location || distM(body.location, inv.zone) > inv.zone.radiusM + Math.min(200, body.location.accuracy || 0)) {
          state.eventRequests ||= [];
          if (!state.eventRequests.some((r) => r.id === inv.id)) state.eventRequests.push({ id: inv.id, name: inv.name, status: 'pending' });
          save(); return { status: 202, body: { pending: true } };
        }
      }
      const a = { id: 'a' + (++state.seq), name: inv.name, date: inv.date, place: inv.place, role: 'guest', photos: 18, mine: 0, guests: 9, hostName: inv.by };
      state.albums.unshift(a); state.invites = state.invites.filter((i) => i !== inv); save();
      return { status: 201, body: { already: false, album: summary(a) } };
    }
    // The host's guest list, removing someone (and allowing them back), and a new guest code
    const people = /^\/api\/albums\/([^/]+)\/(guests|removed|new-code)(?:\/([^/]+))?$/.exec(path);
    if (people) {
      const a = state.albums.find((x) => x.id === people[1]), who = people[3] && decodeURIComponent(people[3]);
      if (!a) return fail(404, 'Album not found.');
      if (a.role !== 'host') return fail(403, 'Only the host can do that.');
      if (people[2] === 'new-code') { a.code = newCode(); save(); return { body: { album: summary(a) } }; }
      a.guestList ||= Array.from({ length: Math.max(0, (a.guests || 1) - 1) }, (_, i) => ({ id: 'guest-' + i, name: NAMES[i] || `Guest ${i + 1}`, avatarUrl: '', since: new Date(Date.now() - (i + 1) * DAY).toISOString() }));
      a.removedList ||= [];
      if (method === 'DELETE') {
        const [from, to] = people[2] === 'guests' ? ['guestList', 'removedList'] : ['removedList', null];
        const p = a[from].find((x) => x.id === who);
        if (!p) return fail(404, to ? 'They’re not in this album.' : 'They’re not on the removed list.');
        a[from] = a[from].filter((x) => x !== p);
        if (to) { a[to].push({ id: p.id, name: p.name, avatarUrl: p.avatarUrl }); a.guests = Math.max(1, a.guests - 1); }
      }
      save(); return { body: { guests: a.guestList, total: a.guestList.length, removed: a.removedList } };
    }
    const m = /^\/api\/albums\/([^/]+)(?:\/(membership|remind|download|hidden|activity\/seen|activity))?$/.exec(path);
    const a = m && state.albums.find((x) => x.id === m[1]);
    if (m && !a) return fail(404, 'Album not found.');
    // The host's activity tab: who joined, who left, who added photos. Host of a public album only
    if (m && (m[2] === 'activity' || m[2] === 'activity/seen')) {
      if (!hasPulse(a)) return fail(403, 'Only the host of a public album can see its activity.');
      if (m[2] === 'activity' && method === 'GET') {
        const since = query?.get('since');
        return { body: { items: (a.activity || []).filter((x) => !since || x.at > since), seenAt: a.activitySeenAt || null, unread: unreadOf(a) } };
      }
      // { upTo } marks what the host has seen so far; anything newer stays unread. Without it, everything is seen
      if (m[2] === 'activity/seen' && method === 'POST') {
        const now = new Date().toISOString(), upTo = typeof body.upTo === 'string' && !Number.isNaN(Date.parse(body.upTo)) ? new Date(body.upTo).toISOString() : now;
        if (upTo > (a.activitySeenAt || '')) a.activitySeenAt = upTo > now ? now : upTo;
        save(); return { body: { seenAt: a.activitySeenAt, unread: unreadOf(a) } };
      }
    }
    if (m && !m[2]) {
      if (method === 'GET') {
        const h = hiddenOf(a);
        const photos = query?.get('hidden') === '1' ? photosOf(a).map((p) => (h.has(p.id) ? { ...p, hidden: true } : p)) : visibleOf(a);
        return { body: { album: { ...summary(a), hiddenCount: hiddenCount(a) }, photos } };
      }
      if (a.role !== 'host') return fail(403, 'Only the host can change the album.');
      if (method === 'PATCH') {
        Object.assign(a, ['name', 'date', 'place'].reduce((o, k) => (body[k] != null ? { ...o, [k]: body[k] } : o), {}));
        if (typeof body.muteActivity === 'boolean') a.muteActivity = body.muteActivity;
        if (typeof body.keepHostCover === 'boolean') a.keepHostCover = body.keepHostCover;
        save(); return { body: { album: summary(a) } };
      }
      if (method === 'DELETE') { state.albums = state.albums.filter((x) => x !== a); save(); return { body: { ok: true } }; }
    }
    if (m && m[2] === 'membership' && method === 'DELETE') { state.albums = state.albums.filter((x) => x !== a); save(); return { body: { ok: true } }; }
    if (m && m[2] === 'remind' && method === 'POST') return { body: { sent: a.waiting || 0 } };
    if (m && m[2] === 'hidden' && method === 'POST') {
      state.hidden ||= {};
      const h = hiddenOf(a), ids = Array.isArray(body.photoIds) ? body.photoIds : [];
      if (body.all === true && body.hidden === false) h.clear();
      else if (!ids.length) return fail(400, 'Choose the photos to hide or show.');
      else ids.forEach((id) => (body.hidden === false ? h.delete(id) : h.add(id)));
      state.hidden[a.id] = [...h]; save();
      return { body: { hiddenCount: hiddenCount(a) } };
    }
    return fail(404, 'Not found.');
  }

  window.momentoFetch = async (path, opts = {}) => {
    const url = new URL(path, 'http://dev.local');
    if (url.pathname === '/api/auth/avatar' && state.signedIn) {
      if ((opts.method || 'GET').toUpperCase() === 'DELETE') state.user.avatarUrl = '';
      else {
        const f = opts.body instanceof FormData ? opts.body.get('avatar') : null;
        if (!f) return new Response(JSON.stringify({ error: 'Choose a photo first.' }), { status: 400 });
        state.user.avatarUrl = await new Promise((resolve, reject) => {
          const img = new Image(), u = URL.createObjectURL(f);
          img.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 256; const k = Math.max(256 / img.width, 256 / img.height); c.getContext('2d').drawImage(img, (256 - img.width * k) / 2, (256 - img.height * k) / 2, img.width * k, img.height * k); URL.revokeObjectURL(u); resolve(c.toDataURL('image/webp', .82)); };
          img.onerror = () => { URL.revokeObjectURL(u); reject(new Error('bad')); };
          img.src = u;
        }).catch(() => null);
        if (!state.user.avatarUrl) return new Response(JSON.stringify({ error: 'That file isn’t a photo Momento can read.' }), { status: 400 });
      }
      state.user.hasAvatar = !!state.user.avatarUrl; save();
      return new Response(JSON.stringify({ user: state.user }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    // The host's album cover: PUT (FormData field "cover") sets it, DELETE takes it off
    const cv = /^\/api\/albums\/([^/]+)\/cover$/.exec(url.pathname), verb = (opts.method || 'GET').toUpperCase();
    if (cv && (verb === 'PUT' || verb === 'DELETE')) {
      const json = (status, out) => new Response(JSON.stringify(out), { status, headers: { 'Content-Type': 'application/json' } });
      await sleep(250);
      if (!state.signedIn) return json(401, { error: 'Log in to continue.', code: 'login-required' });
      const a = state.albums.find((x) => x.id === cv[1]);
      if (!a) return json(404, { error: 'Album not found.' });
      if (a.role !== 'host') return json(403, { error: 'Only the host can change the album.' });
      if (verb === 'DELETE') { delete a.coverData; a.keepHostCover = false; save(); return json(200, { album: summary(a) }); }
      const f = opts.body instanceof FormData ? opts.body.get('cover') : null;
      if (!f) return json(400, { error: 'Choose a photo first.' });
      // Kept small (1000 px, in this browser's storage); the real server keeps a 2500 px preview and a thumbnail
      const data = await new Promise((resolve, reject) => {
        const img = new Image(), u = URL.createObjectURL(f);
        img.onload = () => {
          const k = Math.min(1, 1000 / Math.max(img.width, img.height)), c = document.createElement('canvas');
          c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); resolve(c.toDataURL('image/webp', .8));
        };
        img.onerror = () => { URL.revokeObjectURL(u); reject(new Error('bad')); };
        img.src = u;
      }).catch(() => null);
      if (!data) return json(400, { error: 'That file isn’t a photo Momento can read.' });
      // Same as the server: a cover chosen once the event has started is kept (it would be hidden otherwise)
      a.coverData = data;
      if (albumLifecycle(a).status !== 'upcoming') a.keepHostCover = true;
      save();
      return json(200, { album: summary(a) });
    }
    let body = {};
    try { body = opts.body ? JSON.parse(opts.body) : {}; } catch (e) {}
    // A little delay, so loading states show. Not for keepalive requests (like marking a notification read
    // as you tap it to go to another page): the browser sends those even as the page goes away, so here too
    if (!opts.keepalive) await sleep(20 + Math.random() * 30);
    const { status = 200, body: out } = route((opts.method || 'GET').toUpperCase(), url.pathname, body, url.searchParams);
    return new Response(JSON.stringify(out), { status, headers: { 'Content-Type': 'application/json' } });
  };

  // Photo uploads use XMLHttpRequest (for progress), so they get a stand-in too: it counts the files in
  // and adds them to the album (as sample photos)
  class FakeXHR extends EventTarget {
    constructor() { super(); this.upload = new EventTarget(); this.status = 0; this.response = null; }
    open(method, url) { this.path = new URL(url, location.href).pathname; }
    setRequestHeader() {}   // uploads send the guest's location (X-Momento-Location); nothing checks it here
    send(form) {
      const m = /^\/api\/albums\/([^/]+)\/photos$/.exec(this.path);
      const files = form instanceof FormData ? form.getAll('photos') : [];
      const total = files.reduce((t, f) => t + (f.size || 1), 0) || 1;
      let loaded = 0;
      const tick = setInterval(() => {
        loaded = Math.min(total, loaded + total / 8);
        this.upload.dispatchEvent(Object.assign(new Event('progress'), { lengthComputable: true, loaded, total }));
        if (loaded < total) return;
        clearInterval(tick);
        this.upload.dispatchEvent(new Event('load'));
        setTimeout(() => {
          const a = state.albums.find((x) => x.id === (m && m[1]));
          if (a) { a.photos += files.length; a.mine += files.length; save(); }
          this.status = a ? 201 : 404;
          this.response = a ? { photos: files.map((f, i) => ({ id: `up-${Date.now()}-${i}`, name: f.name })) } : { error: 'Album not found.' };   // (a list, like the real server's)
          this.dispatchEvent(new Event('load'));
        }, 500);
      }, 180);
    }
    abort() {}
  }
  window.XMLHttpRequest = FakeXHR;

  // Other people's actions can't happen in a preview with one visitor, so this plays them: in the console,
  // momentoDev.guestJoins(), momentoDev.guestLeaves() or momentoDev.guestAddsPhotos(8) adds a row to the activity of
  // the public album you host (pass an album id to pick another). The open page picks it up within a minute,
  // or straight away after any refresh of the album list.
  const GUESTS = ['Ava Brooks', 'Kai Nguyen', 'Mia Romano', 'Zane Patel', 'Ines Duarte', 'Omar Haddad', 'Chloe Wen', 'Liam Ford'];
  const playGuest = (type, n, albumId) => {
    const a = state.albums.find((x) => hasPulse(x) && (!albumId || x.id === albumId));
    if (!a) return console.warn('No public album that you host. Create one with "Who can join: public".');
    const name = GUESTS[Math.floor(Math.random() * GUESTS.length)];
    logActivity(a, type, whoIs('u-' + name.split(' ')[0].toLowerCase(), name), n);
    if (type === 'joined') a.guests = (a.guests || 0) + 1;
    if (type === 'left') a.guests = Math.max(0, (a.guests || 1) - 1);
    if (type === 'photos') a.photos += n;
    save();
    document.dispatchEvent(new CustomEvent('momento:albums', { detail: { type: 'refresh' } }));
    return `${name} ${type}`;
  };
  window.momentoDev = {
    // A new notification arrives: momentoDev.notify() is Maya's photos in Maya's 30th; momentoDev.notify('Some text', 'closing')
    // is any other kind. The bell picks it up on its next check
    notify: (title, type = 'photos') => {
      state.notifications ||= [];
      state.notifications.push({ id: 'n' + Date.now(), type, ...(type === 'photos' && !title ? { uploader: 'Maya' } : { title: title || 'Something happened in Maya’s 30th' }),
        albumId: 'a1', at: new Date().toISOString(), read: false, actor: whoIs('u-maya', 'Maya Okafor') });
      save();
      return 'Added. Switch tabs and back (or wait a minute) to see it.';
    },
    guestJoins: (albumId) => playGuest('joined', 1, albumId),
    guestLeaves: (albumId) => playGuest('left', 1, albumId),
    guestAddsPhotos: (n = 5, albumId) => playGuest('photos', n, albumId),
    // Guests loving one photo: momentoDev.cheer('a7', 5) gives Imaad's photo 6 (index 5) n more likes and
    // reactions, so it becomes the cover while the album is live
    cheer: (albumId = 'a7', index = 0, n = 6) => {
      const a = state.albums.find((x) => x.id === albumId);
      if (!a) return console.warn('No album with that id.');
      const s = structuredClone(socialOf(a, index));
      s.likes += n; s.reactions['😍'] = (s.reactions['😍'] || 0) + n; saveSocial(`${a.id}-p${index}`, s);
      document.dispatchEvent(new CustomEvent('momento:albums', { detail: { type: 'refresh' } }));
      const c = coverOf(a);
      return `Cover of ${a.name}: ${c ? `${c.source}${c.photoId ? ' ' + c.photoId : ''}` : 'none'}`;
    },
  };

  // A small reminder on screen, with the way out
  addEventListener('DOMContentLoaded', () => {
    const b = document.createElement('a');
    b.href = '?dev=off'; b.textContent = 'Dev preview · exit';
    b.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:9999;padding:.4rem .85rem;border-radius:100px;font:600 .75rem system-ui,sans-serif;color:#2E2C3A;text-decoration:none;'
      + 'background:rgba(255,255,255,.72);border:1px solid rgba(255,255,255,.85);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);box-shadow:0 4px 14px -6px rgba(46,44,58,.4)';
    // On a phone-width screen it shrinks to a faint "Dev" tag, so it doesn't look like part of the
    // layout sitting on top of the page
    const narrow = matchMedia('(max-width: 700px)');
    const fit = () => {
      b.textContent = narrow.matches ? 'Dev · exit' : 'Dev preview · exit';
      b.style.opacity = narrow.matches ? '.55' : '1';
      b.style.left = narrow.matches ? 'auto' : '12px';
      b.style.right = narrow.matches ? '8px' : 'auto';
      b.style.bottom = narrow.matches ? 'calc(8px + env(safe-area-inset-bottom, 0px))' : '12px';
    };
    narrow.addEventListener('change', fit);
    fit();
    document.body.append(b);
  });
})();
