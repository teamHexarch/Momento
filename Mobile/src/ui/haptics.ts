import * as Haptics from 'expo-haptics';

/** The site's hover and press feedback, felt: a light tick for presses, a firmer one when something is done */
export const tick = () => { Haptics.selectionAsync().catch(() => {}); };
export const success = () => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); };
