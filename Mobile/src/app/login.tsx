import { useLocalSearchParams } from 'expo-router';
import { AuthScreen } from '@/auth/AuthScreen';

export default function Login() {
  // an account kept on this phone whose login ended comes here with its email (Switch account)
  const { email } = useLocalSearchParams<{ email?: string }>();
  return <AuthScreen initial="login" email={typeof email === 'string' ? email : undefined} />;
}
