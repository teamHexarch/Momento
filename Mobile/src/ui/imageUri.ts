/**
 * A picture as the server sends it: an address, or an album cover, which is
 * { source, url, thumbUrl } (Server/src/controllers/albumController.js coverOf, coverService.js hostCover).
 */
export type Cover = { source?: string; url?: string; thumbUrl?: string; [k: string]: unknown };
export type Picture = string | Cover | null | undefined;

const isAddress = (v: unknown): v is string => typeof v === 'string' && /^(https?|file|content|data):/i.test(v.trim());

/**
 * The address to give <Image source={{ uri }}>, or undefined when there's nothing safe to show.
 * Android's image view throws a native error, which closes the app, when uri is anything but a string, so every
 * picture from the server goes through here: a cover object gives its thumbnail (or full picture with 'full'),
 * and anything else that isn't an address gives undefined, so the caller shows its placeholder instead.
 */
export function imageUri(v: unknown, size: 'thumb' | 'full' = 'thumb'): string | undefined {
  if (isAddress(v)) return v.trim();
  if (v && typeof v === 'object') {
    const { url, thumbUrl } = v as Cover;
    const pick = size === 'thumb' ? thumbUrl ?? url : url ?? thumbUrl;
    if (isAddress(pick)) return pick.trim();
  }
  return undefined;
}
