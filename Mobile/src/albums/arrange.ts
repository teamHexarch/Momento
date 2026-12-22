/**
 * How an album's photos are laid out once sorted: the plain grid, or in groups under headings, by the day they were
 * added or taken or by who added them. Also where each one then sits, so the photos can glide from one arrangement to
 * the next. No imports here: the tests read this file with plain Node.
 */

/** `uploaded` is the plain grid, newest first; the others have headings */
export type Look = 'uploaded' | 'added' | 'taken' | 'uploader';

type Shown = { id: string; by: string; mine?: boolean; at?: string; takenAt?: string | null };

export type Group<P> = {
  key: string;
  /** a day's group: any time on it (the first photo's) */
  day?: string;
  /** a person's group */
  who?: { name: string; mine: boolean };
  photos: P[];
};
export type Row<P> = { key: string; heading: Group<P> } | { key: string; photos: P[] };

const time = (value?: string | null) => {
  const ms = value ? new Date(value).getTime() : NaN;
  return Number.isNaN(ms) ? null : ms;
};
/** The phone's own day, so a photo at five to midnight and one at five past are a day apart */
const dayOf = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
/** The date a look goes by: when it was taken, or when it was added */
export const dated = (p: Shown, look: Look) => (look === 'taken' ? p.takenAt : p.at) ?? null;

/** Newest first; ones with no date keep the order they came in, after the rest */
const newest = <P extends Shown>(photos: P[], look: Look) =>
  photos.map((p, i) => ({ p, i, t: time(dated(p, look)) }))
    .sort((a, b) => (b.t ?? -Infinity) - (a.t ?? -Infinity) || a.i - b.i).map((x) => x.p);

/** The photos in their groups, in the order they're shown. The plain grid is one group */
export function groups<P extends Shown>(photos: P[], look: Look): Group<P>[] {
  if (look === 'uploaded') return photos.length ? [{ key: 'all', photos: newest(photos, look) }] : [];
  const by = new Map<string, Group<P>>();
  for (const p of newest(photos, look)) {
    const t = time(dated(p, look));
    const key = look === 'uploader' ? (p.mine ? 'you' : `by:${p.by}`) : t === null ? 'none' : dayOf(t);
    const group = by.get(key);
    if (group) group.photos.push(p);
    else by.set(key, { key, photos: [p], ...(look === 'uploader' ? { who: { name: p.by, mine: !!p.mine } } : t !== null && { day: dated(p, look)! }) });
  }
  const all = [...by.values()];
  // days are newest first already, with the undated last; people are you, then by name
  return look === 'uploader' ? all.sort((a, b) => Number(b.who!.mine) - Number(a.who!.mine) || a.who!.name.localeCompare(b.who!.name)) : all;
}

/** The list's rows: a heading for each group, unless it's the plain grid, and its photos `cols` at a time */
export function rows<P extends Shown>(list: Group<P>[], look: Look, cols: number): Row<P>[] {
  const out: Row<P>[] = [];
  for (const g of list) {
    if (look !== 'uploaded') out.push({ key: `h:${g.key}`, heading: g });
    for (let i = 0; i < g.photos.length; i += cols) out.push({ key: `p:${g.photos[i].id}`, photos: g.photos.slice(i, i + cols) });
  }
  return out;
}

export type Place = { x: number; y: number };
export type Sizes = { tile: number; gap: number; pad: number; heading: number };

/** Where every photo and heading sits, from the top of the first row; x runs from the reading direction's start. `lines` are the rows of photos (see sweep.ts) */
export function places<P extends Shown>(list: Row<P>[], { tile, gap, pad, heading }: Sizes) {
  const photos = new Map<string, Place>();
  const headings = new Map<string, Place>();
  const lines: { y: number; from: number; n: number }[] = [];
  let y = 0;
  for (const row of list) {
    if ('heading' in row) { headings.set(row.key, { x: pad, y }); y += heading + gap; continue; }
    lines.push({ y, from: photos.size, n: row.photos.length });
    row.photos.forEach((p, i) => photos.set(p.id, { x: pad + i * (tile + gap), y }));
    y += tile + gap;
  }
  return { photos, headings, lines, height: y };
}

export type Move = { id: string; from: Place | null; to: Place | null };

/**
 * What moves between two arrangements, for the part of the page in view (`top` to `bottom`): a photo seen in both
 * glides from one place to the other; one seen in only one of them has nowhere to come from, or go to, and fades there.
 */
export function moves(before: Map<string, Place>, after: Map<string, Place>, tile: number, top: number, bottom: number): Move[] {
  const seen = (p?: Place) => (p && p.y + tile > top && p.y < bottom ? p : null);
  const out: Move[] = [];
  for (const [id, place] of after) {
    const to = seen(place);
    const from = seen(before.get(id));
    if (to || from) out.push({ id, from, to });
  }
  for (const [id, place] of before) if (!after.has(id) && seen(place)) out.push({ id, from: place, to: null });
  return out;
}
