/**
 * How the website splits an upload (Client/src/page-scripts/albums.js): batches of at most 3 photos or 24 MB,
 * 3 batches at a time, 4 tries each. A file over the limit is skipped before sending.
 */
export const BATCH_FILES = 3;
export const BATCH_BYTES = 24 * 1048576;
export const PARALLEL = 3;
export const TRIES = 4;

export type Sized = { size: number };

export function planBatches<T extends Sized>(files: T[], maxFiles = BATCH_FILES, maxBytes = BATCH_BYTES): T[][] {
  const out: T[][] = [];
  let cur: T[] = [];
  let bytes = 0;
  for (const f of files) {
    if (cur.length && (cur.length >= maxFiles || bytes + f.size > maxBytes)) { out.push(cur); cur = []; bytes = 0; }
    cur.push(f);
    bytes += f.size;
  }
  if (cur.length) out.push(cur);
  return out;
}

const RAW = /\.(dng|cr2|cr3|nef|nrw|arw|srf|sr2|raf|orf|rw2|pef|srw|x3f|3fr|iiq|rwl|erf|mrw|kdc|dcr)$/i;
export const isRaw = (name: string) => RAW.test(name);

/** Too big for the server (sizes from GET /api/config, in MB) */
export function tooBig(name: string, size: number, limits?: { maxPhotoMB: number; maxRawMB: number }): boolean {
  if (!limits) return false;
  return size > (isRaw(name) ? limits.maxRawMB : limits.maxPhotoMB) * 1048576;
}

/** Wait before try n (1, 2, 3…): 1.5 s, 3 s, 6 s… */
export const backoff = (n: number) => 1500 * 2 ** (n - 1);

/** Errors worth trying again: offline, timeouts, server overload. Not: closed album, no consent, too big… */
export function retryable(status: number): boolean {
  return status === 0 || status === 408 || status === 429 || status >= 500;
}
