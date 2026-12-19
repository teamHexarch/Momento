import { useAccount } from '@/auth/AccountProvider';
import { CreateTab } from '@/create/CreateTab';
import { RequireLogin } from '@/ui/RequireLogin';

/**
 * Create, a tab of its own: a new event or album (Audit #2, Issue 1). Open to everyone; logged out, the account is
 * asked for at the last step. Logging in starts the form afresh, so it picks up what was kept.
 */
export default function NewTab() {
  const { user } = useAccount();
  return <RequireLogin guests><CreateTab key={user?.id ?? 'guest'} /></RequireLogin>;
}
