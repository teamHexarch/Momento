import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { store } from '@/store';
import { announceNew } from './announce';

/**
 * While the app is closed, Android runs this every 15 minutes or so (when the phone allows it: battery saver
 * and Doze can delay it). It asks the server for new notifications and shows them on the phone. This stands in
 * for push notifications until the server can send them to apps.
 */
const TASK = 'momento-check-notifications';

TaskManager.defineTask(TASK, async () => {
  try {
    await store.load();
    // dev mode's demo notifications aren't announced on the phone
    if (store.get('dev-mode') !== '1') await announceNew();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

export async function registerBackgroundCheck() {
  if (await TaskManager.isTaskRegisteredAsync(TASK)) return;
  await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 15 });
}

export async function unregisterBackgroundCheck() {
  if (await TaskManager.isTaskRegisteredAsync(TASK)) await BackgroundTask.unregisterTaskAsync(TASK);
}
