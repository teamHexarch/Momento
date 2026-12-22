import type { ReactNode } from 'react';
import { Modal } from 'react-native';

/**
 * Over everything there is, for the pop-ups that stand at the app's root (questions, the calendar): Android's own window
 * for pop-ups. On iPhone see TopLayer.ios.tsx
 */
export function TopLayer({ onBack, children }: { onBack: () => void; children: ReactNode }) {
  return <Modal transparent visible animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onBack}>{children}</Modal>;
}

/** The same for a toast, which leaves the page under it to be touched. Android's pages never cover the root, so it needs nothing */
export function ToastLayer({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
