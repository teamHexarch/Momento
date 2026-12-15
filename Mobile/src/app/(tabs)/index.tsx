import { useAccount } from '@/auth/AccountProvider';
import { CreateTab } from '@/create/CreateTab';
import HomeScreen from '@/home/HomeScreen';

/**
 * The tab the app opens on. Signed in: Create, for a new event or album. Signed out (or with the email not yet
 * confirmed): the welcome, since creating needs an account
 */
export default function FirstTab() {
  const { user } = useAccount();
  return user && user.emailVerified !== false ? <CreateTab /> : <HomeScreen />;
}
