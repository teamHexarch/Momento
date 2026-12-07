import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { api, ApiError, rawRequest, enc, type AlbumDetail, type Photo, type UploadCheck } from '@/api';

/** Photos of open albums, shared with the full-size viewer (so swiping works without loading again) */
export const albumPhotos = new Map<string, Photo[]>();

export type Sort = { by: 'uploaded' | 'taken' | 'name' | 'uploader'; order: 'asc' | 'desc' };

/**
 * One album and its photos, kept up to date the way the website does it (albums.js): load pages of 200, then
 * ask GET /api/albums/:id/version every 3 seconds (an ETag, so an unchanged album costs almost nothing), slowing
 * to 15 and 30 seconds while nothing changes. When the stamp moves, fetch only what changed since (?since=).
 */
export function useAlbum(id: string, sort: Sort) {
  const [album, setAlbum] = useState<AlbumDetail | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [checks, setChecks] = useState<UploadCheck[]>([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<ApiError | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const next = useRef<string | null>(null);
  const since = useRef<number | null>(null);
  const etag = useRef<string | null>(null);
  const quiet = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setList = useCallback((fn: (p: Photo[]) => Photo[]) => {
    setPhotos((cur) => { const out = fn(cur); albumPhotos.set(id, out); return out; });
  }, [id]);

  const load = useCallback(async () => {
    try {
      const page = await api.albums.page(id, { limit: 200, sort: sort.by, order: sort.order });
      setAlbum(page.album);
      setList(() => page.photos);
      setChecks(page.checks ?? []);
      setTotal(page.total ?? page.photos.length);
      next.current = page.nextBefore ?? null;
      since.current = page.nextSince ?? Date.now();
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError(String(e), 0));
    }
  }, [id, sort.by, sort.order, setList]);

  const loadMore = useCallback(async () => {
    if (!next.current || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await api.albums.page(id, { limit: 200, before: next.current, sort: sort.by, order: sort.order });
      next.current = page.nextBefore ?? null;
      setList((cur) => {
        const have = new Set(cur.map((p) => p.id));
        return [...cur, ...page.photos.filter((p) => !have.has(p.id))];
      });
    } catch { /* the next scroll tries again */ } finally { setLoadingMore(false); }
  }, [id, sort.by, sort.order, loadingMore, setList]);

  /** Fold in what changed since the last look: new or edited photos, and removed ones */
  const catchUp = useCallback(async () => {
    if (since.current == null) return;
    const ch = await api.albums.changes(id, since.current);
    if (ch.tooMany) { await load(); return; }
    since.current = ch.nextSince;
    setTotal(ch.total);
    if (ch.checks) setChecks(ch.checks);
    const gone = new Set(ch.removed);
    setList((cur) => {
      const changed = new Map(ch.photos.map((p) => [p.id, p]));
      const kept = cur.filter((p) => !gone.has(p.id)).map((p) => changed.get(p.id) ?? p);
      const have = new Set(kept.map((p) => p.id));
      const fresh = ch.photos.filter((p) => !have.has(p.id));
      // New uploads go first when the album is sorted newest first, otherwise at the end until the next full load
      return sort.by === 'uploaded' && sort.order !== 'asc' ? [...fresh.reverse(), ...kept] : [...kept, ...fresh];
    });
    // The album's own details (name, cover, counts) may have changed too
    api.albums.page(id, { limit: 1 }).then((p) => setAlbum(p.album)).catch(() => {});
  }, [id, load, setList, sort.by, sort.order]);

  const check = useCallback(async () => {
    try {
      const res = await rawRequest(`/api/albums/${enc(id)}/version`, { headers: etag.current ? { 'If-None-Match': etag.current } : {} });
      if (res.status === 304) { quiet.current += 1; return; }
      if (!res.ok) { quiet.current += 3; return; }
      const tag = res.headers.get('ETag');
      const changed = etag.current !== null && tag !== etag.current;
      etag.current = tag;
      if (changed) { quiet.current = 0; await catchUp(); }
    } catch { quiet.current += 3; }
  }, [id, catchUp]);

  useEffect(() => {
    load();
    let stopped = false;
    const tick = async () => {
      await check();
      if (stopped) return;
      const wait = quiet.current < 20 ? 3000 : quiet.current < 60 ? 15000 : 30000;
      timer.current = setTimeout(tick, wait);
    };
    const start = () => { if (!timer.current) timer.current = setTimeout(tick, 3000); };
    const stop = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };
    start();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') { quiet.current = 0; check(); start(); } else stop(); });
    return () => { stopped = true; stop(); sub.remove(); };
  }, [load, check]);

  return {
    album, photos, checks, total, error, loadingMore, hasMore: !!next.current,
    reload: load, loadMore, catchUp,
    setAlbum, setList,
    /** Something happened here (upload, delete): look again now and keep checking often */
    poke: () => { quiet.current = 0; catchUp().catch(() => {}); },
  };
}
