import { AlbumsScreen } from '@/albums/AlbumsScreen';
import { RequireLogin } from '@/ui/RequireLogin';

/** My albums (the site's /albums), which is what the app opens on when you're signed in */
export default function AlbumsTab() {
  return <RequireLogin><AlbumsScreen /></RequireLogin>;
}
