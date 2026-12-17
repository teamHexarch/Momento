import { useAccount } from '@/auth/AccountProvider';
import HomeScreen from '@/home/HomeScreen';
import AlbumsTab from './albums';

/**
 * The tab the app opens on. Signed in: your albums, which is what people mostly come back for (Audit #2, Issue 1);
 * Create has its own tab (new.tsx). Signed out (or with the email not yet confirmed): the welcome, since albums need
 * an account. While the first account check runs, the welcome stays empty, so neither flashes past.
 */
export default function FirstTab() {
  const { user } = useAccount();
  return user && user.emailVerified !== false ? <AlbumsTab /> : <HomeScreen />;
}
