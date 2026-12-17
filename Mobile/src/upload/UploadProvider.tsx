import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { File, UploadType } from 'expo-file-system';
import { api, API_BASE, ApiError, USER_AGENT, SITE, enc } from '@/api';
import { devMode } from '@/dev/devMode';
import { useAccount } from '@/auth/AccountProvider';
import { ownsSession } from '@/auth/accountList';
import { t } from '@/i18n';
import { useFeedback } from '@/ui/Feedback';
import { cookieHeader, storeSetCookie } from '../../modules/momento-cookies';
import { backoff, PARALLEL, planBatches, retryable, TRIES, tooBig } from './batches';

export type UploadItem = {
  key: string; albumId: string; uri: string; name: string; size: number; mimeType: string;
  state: 'waiting' | 'sending' | 'done' | 'skipped' | 'failed'; error?: string; sent: number;
  /** the account that chose the photo: it's only ever sent as that account (Audit #2, Issue 6, several accounts) */
  owner: string;
};
type Uploads = {
  items: UploadItem[];
  /** Choose photos (gallery or camera) and send them to the album */
  pick: (albumId: string, from: 'library' | 'camera') => Promise<void>;
  retryFailed: (albumId: string) => void;
  clearFinished: (albumId: string) => void;
  /** Called after photos reach an album, so its screen looks again */
  onUploaded: (fn: (albumId: string) => void) => () => void;
};
const Ctx = createContext<Uploads | null>(null);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const header = (h: Record<string, string>, name: string) => h[name] ?? h[name.toLowerCase()] ?? Object.entries(h).find(([k]) => k.toLowerCase() === name)?.[1];

/**
 * The upload queue, after the website's (albums.js): batches of 3 photos or 24 MB, 3 at a time, 4 tries with
 * back-off, failed batches split into single photos. Straight to storage when the server says so
 * (GET /api/config uploads.direct: sha256, signed PUT, then /uploads/process), otherwise multipart to
 * POST /api/albums/:id/photos (field "photos"), which sends a Content-Length as the server requires.
 */
export function UploadProvider({ children }: { children: ReactNode }) {
  const { config, user } = useAccount();
  // who is using the app right now; a photo queued by someone else is never sent (they logged out or switched)
  const who = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    who.current = user?.id;
    return () => { who.current = undefined; };
  }, [user?.id]);
  const active = useCallback((owner: string) => devMode.on()
    ? !!owner && owner === who.current
    : ownsSession(owner, who.current, cookieHeader(API_BASE)), []);
  const check = useCallback((owner: string) => {
    const cookies = cookieHeader(API_BASE);
    if (!ownsSession(owner, who.current, cookies)) throw new ApiError(t('Not uploaded: you changed account'), 403);
    return cookies;
  }, []);
  const { toast, confirm } = useFeedback();
  const [items, setItems] = useState<UploadItem[]>([]);
  const queue = useRef<UploadItem[][]>([]);
  const running = useRef(0);
  const listeners = useRef(new Set<(albumId: string) => void>());
  const consentAsked = useRef(new Map<string, Promise<boolean>>());

  // Each photo's state right now (the batches below hold copies from when they were queued)
  const states = useRef(new Map<string, UploadItem['state']>());
  const patch = useCallback((keys: string[], p: Partial<UploadItem>) => {
    const set = new Set(keys);
    if (p.state) keys.forEach((k) => states.current.set(k, p.state!));
    setItems((cur) => cur.map((it) => (set.has(it.key) ? { ...it, ...p } : it)));
  }, []);
  const unfinished = (batch: UploadItem[]) => batch.filter((b) => !['done', 'skipped', 'failed'].includes(states.current.get(b.key) ?? ''));

  /** The upload agreement (UPLOAD_CONSENT on the server): asked once per album */
  const agree = useCallback((albumId: string, termsVersion: string, owner: string) => {
    const key = JSON.stringify([owner, albumId, termsVersion]);
    let p = consentAsked.current.get(key);
    if (!p) {
      p = (async () => {
        const ok = await confirm({
          title: t('Add your photos?'),
          body: t('You took these photos or have the right to share them, and they follow the Terms ($1).', `${SITE}/terms`),
          ok: t('I agree'),
        });
        if (!active(owner)) return false;
        if (ok) await api.albums.consent(albumId, termsVersion);
        return ok;
      })().finally(() => setTimeout(() => consentAsked.current.delete(key), 1000));
      consentAsked.current.set(key, p);
    }
    return p;
  }, [active, confirm]);

  /** One batch to the server; throws ApiError */
  const sendBatch = useCallback(async (batch: UploadItem[]) => {
    const albumId = batch[0].albumId;
    const owner = batch[0].owner;
    const keys = batch.map((b) => b.key);
    patch(keys, { state: 'sending', sent: 0, error: undefined });
    // dev mode: the photos look sent, and stay on the phone
    if (devMode.on()) {
      await new Promise((done) => setTimeout(done, 600));
      batch.forEach((b) => patch([b.key], { state: 'done', sent: b.size }));
      return;
    }
    // A cheap call first through the app's own connection: if the login is due to rotate, it happens here,
    // where the new cookie is saved for sure, not in the middle of an upload
    await api.notifications.unread().catch(() => {});

    if (config?.uploads?.direct) {
      const files = await Promise.all(batch.map(async (b) => ({ name: b.name, size: b.size, sha256: (await new File(b.uri).digest('SHA-256')).toLowerCase() })));
      check(owner);
      const plan = await api.albums.planUploads(albumId, files);
      plan.skipped.forEach((i) => patch([batch[i].key], { state: 'skipped', sent: batch[i].size }));
      batch.forEach((b) => { if (plan.tooBig.includes(b.name)) patch([b.key], { state: 'failed', error: t('Too big to upload') }); });
      for (const link of plan.uploads) {
        check(owner);
        const b = batch[link.i];
        const task = new File(b.uri).createUploadTask(link.url, { httpMethod: 'PUT', uploadType: UploadType.BINARY_CONTENT, headers: link.headers });
        const sub = task.addListener('progress', (e) => patch([b.key], { sent: e.bytesSent }));
        try {
          const res = await task.uploadAsync();
          if (res.status < 200 || res.status >= 300) throw new ApiError(t('The photo didn’t arrive. Try again.'), res.status);
        } finally { sub.remove(); task.release(); }
      }
      check(owner);
      if (plan.uploads.length) await api.albums.processUploads(albumId, plan.uploads.map((u) => u.ticket));
      patch(plan.uploads.map((u) => batch[u.i].key), { state: 'done' });
      return;
    }

    // Multipart, one photo per request (each one's progress shows, and a failure costs only that photo)
    for (const b of batch) {
      const url = `${API_BASE}/api/albums/${enc(albumId)}/photos`;
      const cookies = check(owner);
      const task = new File(b.uri).createUploadTask(url, {
        httpMethod: 'POST', uploadType: UploadType.MULTIPART, fieldName: 'photos', mimeType: b.mimeType,
        // Native uploads don't share the app's cookie jar: the login goes along by hand, and any new one comes back
        headers: { Cookie: cookies, 'User-Agent': USER_AGENT, Accept: 'application/json' },
      });
      const sub = task.addListener('progress', (e) => patch([b.key], { sent: e.bytesSent }));
      try {
        const res = await task.uploadAsync();
        // A late response from an old login must not replace the new account's cookie.
        if (active(owner) && cookieHeader(API_BASE) === cookies) storeSetCookie(API_BASE, header(res.headers, 'set-cookie'));
        let data: Record<string, unknown> = {};
        try { data = JSON.parse(res.body || '{}'); } catch { data = {}; }
        if (res.status < 200 || res.status >= 300) {
          throw new ApiError(typeof data.error === 'string' ? data.error : t('The photo didn’t arrive. Try again.'), res.status, typeof data.code === 'string' ? data.code : undefined, data);
        }
        patch([b.key], { state: data.skipped ? 'skipped' : 'done', sent: b.size });
      } finally { sub.remove(); task.release(); }
    }
  }, [active, check, config, patch]);

  const pump = useCallback(function pump() {
    while (running.current < PARALLEL && queue.current.length) {
      const batch = queue.current.shift()!;
      running.current += 1;
      (async () => {
        const albumId = batch[0].albumId;
        for (let attempt = 1; attempt <= TRIES; attempt++) {
          try {
            const left = unfinished(batch);
            if (left.some((b) => b.owner !== batch[0].owner || !active(b.owner))) {
              patch(left.map((b) => b.key), { state: 'failed', error: t('Not uploaded: you changed account') });
              return;
            }
            if (left.length) await sendBatch(left);
            listeners.current.forEach((fn) => fn(albumId));
            return;
          } catch (e) {
            const err = e instanceof ApiError ? e : new ApiError(e instanceof Error ? e.message : String(e), 0);
            if (!active(batch[0].owner)) {
              patch(unfinished(batch).map((b) => b.key), { state: 'failed', error: t('Not uploaded: you changed account') });
              return;
            }
            if (err.code === 'consent-required' && typeof err.data.termsVersion === 'string') {
              if (await agree(albumId, err.data.termsVersion, batch[0].owner).catch(() => false)) { attempt -= 1; continue; }
              patch(batch.map((b) => b.key), { state: 'failed', error: t('Not uploaded: you didn’t agree') });
              return;
            }
            if (retryable(err.status) && attempt < TRIES) {
              await sleep(backoff(attempt));
              continue;
            }
            // A batch that keeps failing: its photos try one by one, so one bad file doesn't hold back the rest
            const left = unfinished(batch);
            if (left.length > 1 && retryable(err.status)) {
              left.forEach((b) => queue.current.push([b]));
              patch(left.map((b) => b.key), { state: 'waiting' });
              return;
            }
            patch(left.map((b) => b.key), { state: 'failed', error: err.message });
            if (['closed', 'not-open-yet', 'UPLOAD_LIMIT'].includes(err.code ?? '')) toast(err.message, undefined, { danger: true });
            return;
          }
        }
      })().finally(() => { running.current -= 1; pump(); });
    }
  }, [active, sendBatch, agree, patch, toast]);

  const enqueue = useCallback((albumId: string, assets: ImagePicker.ImagePickerAsset[], owner: string) => {
    if (!active(owner)) { toast(t('Not uploaded: you changed account')); return; }
    const fresh: UploadItem[] = [];
    const big: string[] = [];
    for (const a of assets) {
      const name = a.fileName || a.uri.split('/').pop() || 'photo.jpg';
      const size = a.fileSize ?? new File(a.uri).size ?? 0;
      if (tooBig(name, size, config?.uploads)) { big.push(name); continue; }
      fresh.push({ key: `${Date.now()}-${Math.random().toString(36).slice(2)}`, albumId, uri: a.uri, name, size, mimeType: a.mimeType || 'image/jpeg', state: 'waiting', sent: 0, owner });
    }
    if (big.length) toast(t('%1 photos are too big', big.length), t('Photos can be up to %1 MB each.', config?.uploads?.maxPhotoMB ?? 50), { danger: true });
    if (!fresh.length) return;
    setItems((cur) => [...cur, ...fresh]);
    queue.current.push(...planBatches(fresh));
    pump();
  }, [active, config, pump, toast]);

  const pick = useCallback(async (albumId: string, from: 'library' | 'camera') => {
    const owner = user?.id;
    if (!owner || !active(owner)) return;
    if (from === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) { toast(t('Camera access is off'), t('Turn it on in your phone’s settings to take photos.'), { danger: true }); return; }
      const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1, exif: false });
      if (!res.canceled) enqueue(albumId, res.assets, owner);
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 200, quality: 1, exif: false, orderedSelection: true });
    if (!res.canceled) enqueue(albumId, res.assets, owner);
  }, [active, enqueue, toast, user?.id]);

  const retryFailed = useCallback((albumId: string) => {
    // only the account in use's own photos: another account's stay failed
    const failed = items.filter((i) => i.albumId === albumId && i.state === 'failed' && i.owner === who.current);
    if (!failed.length) return;
    patch(failed.map((f) => f.key), { state: 'waiting', error: undefined, sent: 0 });
    queue.current.push(...planBatches(failed.map((f) => ({ ...f, state: 'waiting' as const }))));
    pump();
  }, [items, patch, pump]);

  const clearFinished = useCallback((albumId: string) => {
    setItems((cur) => cur.filter((i) => i.owner !== user?.id || i.albumId !== albumId || i.state === 'waiting' || i.state === 'sending'));
  }, [user?.id]);

  const onUploaded = useCallback((fn: (albumId: string) => void) => {
    listeners.current.add(fn);
    return () => { listeners.current.delete(fn); };
  }, []);

  const value = useMemo(() => ({ items: items.filter((i) => i.owner === user?.id), pick, retryFailed, clearFinished, onUploaded }), [user?.id, items, pick, retryFailed, clearFinished, onUploaded]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useUploads(): Uploads {
  const v = useContext(Ctx);
  if (!v) throw new Error('useUploads outside UploadProvider');
  return v;
}
