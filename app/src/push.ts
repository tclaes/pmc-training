import * as Notifications from 'expo-notifications';
import { register } from './api';

export type PushState = 'ok' | 'denied' | 'failed';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldPlaySound: true, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
});

/** Asks permission, gets this phone's address and stores it with the chosen groups. */
export async function enablePush(groups: string[] | null): Promise<PushState> {
  try {
    // Android shows the permission question only once a channel exists.
    await Notifications.setNotificationChannelAsync('status', {
      name: 'Trainingsstatus', importance: Notifications.AndroidImportance.HIGH,
    });
    let { granted, canAskAgain } = await Notifications.getPermissionsAsync();
    if (!granted && canAskAgain) ({ granted } = await Notifications.requestPermissionsAsync());
    if (!granted) return 'denied';
    const token = await Notifications.getDevicePushTokenAsync();
    await register(String(token.data), groups);
    return 'ok';
  } catch (e) {
    console.warn('Push registration failed', e);
    return 'failed';
  }
}
