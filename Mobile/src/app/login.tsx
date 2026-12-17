import { useLocalSearchParams } from 'expo-router';
import { AuthScreen } from '@/auth/AuthScreen';

/** switching=<email>: Settings' Switch Account has just logged that account out (Audit #2 Issue 19) */
export default function Login() {
  const { switching } = useLocalSearchParams<{ switching?: string }>();
  return <AuthScreen initial="login" switchedFrom={switching || undefined} />;
}
