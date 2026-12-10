import { Directory, File, Paths } from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { api, API_BASE, ApiError, USER_AGENT, enc, type Photo } from '@/api';
import { t } from '@/i18n';
import { cookieHeader } from '../../modules/momento-cookies';

/** Downloads go through the native file client, which doesn't share the app's cookie jar: send the login by hand */
async function authHeaders() {
  // A cheap call first, so a login that is due to rotate does it here (where the new cookie is kept)
  await api.notifications.unread().catch(() => {});
  return { Cookie: cookieHeader(API_BASE), 'User-Agent': USER_AGENT };
}

function scratch(): Directory {
  const dir = new Directory(Paths.cache, 'downloads');
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

/** Photos to the phone's gallery, in a "Momento" album (GET /api/photos/:id/download: the original file) */
export async function downloadPhotos(photos: Pick<Photo, 'id' | 'downloadUrl' | 'name'>[]): Promise<number> {
  const perm = await MediaLibrary.requestPermissionsAsync(true, ['photo']);
  if (!perm.granted) throw new ApiError(t('Allow Momento to save photos to your gallery, in your phone’s settings.'), 0, 'no-permission');
  const headers = await authHeaders();
  let album = await MediaLibrary.Album.get('Momento').catch(() => null);
  let saved = 0;
  for (const p of photos) {
    const url = p.downloadUrl || `${API_BASE}/api/photos/${enc(p.id)}/download`;
    const dest = new File(scratch(), `${p.id}-${(p.name || 'photo.jpg').replace(/[^\w.\-]+/g, '_')}`);
    if (dest.exists) dest.delete();
    const file = await File.downloadFileAsync(url, dest, { headers });
    const asset = await MediaLibrary.Asset.create(file.uri, album ?? undefined);
    if (!album) album = await MediaLibrary.Album.create('Momento', [asset]).catch(() => null);
    file.delete();
    saved += 1;
  }
  return saved;
}

/**
 * The whole album as a zip (GET /api/albums/:id/download), then the share sheet to keep it (Files, Drive…).
 * A big album is zipped on the server first: it answers with a redirect to the website instead of a zip, and
 * the person hears when it's ready.
 */
export async function downloadAlbumZip(albumId: string, name: string): Promise<'shared' | 'preparing'> {
  const headers = await authHeaders();
  const dest = new File(scratch(), `${name.replace(/[^\w\- ]+/g, '').trim() || 'album'}.zip`);
  if (dest.exists) dest.delete();
  const file = await File.downloadFileAsync(`${API_BASE}/api/albums/${enc(albumId)}/download`, dest, { headers });
  const handle = file.open();
  const head = handle.readBytesSync(2);
  handle.close();
  if (head[0] !== 0x50 || head[1] !== 0x4b) { // not "PK": the server is preparing it
    file.delete();
    throw new ApiError(t('This album is big, so it’s being zipped. You’ll get a notification when it’s ready.'), 202, 'zip-preparing');
  }
  await Sharing.shareAsync(file.uri, { mimeType: 'application/zip', dialogTitle: name });
  return 'shared';
}
