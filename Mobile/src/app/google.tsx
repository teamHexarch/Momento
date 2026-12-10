import { useEffect } from 'react';
import { router } from 'expo-router';

/**
 * momento://google: Google sign-in coming back from the browser (auth/googleSignIn.ts). The sign-in screen that opened
 * the browser picks up the ticket itself, so this route only steps back to it (or to Log in, if the app had restarted).
 */
export default function GoogleReturn() {
  useEffect(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/login');
  }, []);
  return null;
}
