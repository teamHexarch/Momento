import type { ReactNode } from 'react';

/** Signing in fills an Android phone's whole screen, so the app's edges are its own. OwnEdges.ios.tsx measures the iPhone's card */
export function OwnEdges({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
