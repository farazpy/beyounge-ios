import Constants from 'expo-constants';

type NotificationsModule = typeof import('expo-notifications');

function isExpoGo(): boolean {
  // StoreClient also includes custom development builds, which do contain native modules.
  return Constants.appOwnership === 'expo';
}

function getNotificationsModule(): NotificationsModule | null {
  try {
    // Local notifications are available in Expo Go; remote push registration is separate.
    return require('expo-notifications') as NotificationsModule;
  } catch {
    return null;
  }
}

export function initNotificationsHandler(): void {
  const mod = getNotificationsModule();
  if (!mod) return;
  mod.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export async function getNativePushToken(): Promise<string | null> {
  if (isExpoGo()) return null;
  const mod = getNotificationsModule();
  if (!mod) return null;
  const { status } = await mod.getPermissionsAsync();
  if (status !== 'granted') return null;
  const tokenRes = await mod.getDevicePushTokenAsync().catch(() => null);
  return tokenRes?.data ? String(tokenRes.data) : null;
}

export async function scheduleDailyCoachNotification(
  title: string,
  body: string,
  hour: number,
  minute: number,
  identifier?: string
): Promise<boolean> {
  if (!Number.isInteger(hour) || hour < 0 || hour > 23 || !Number.isInteger(minute) || minute < 0 || minute > 59) {
    throw new Error('Reminder time must be a valid hour and minute.');
  }
  const mod = getNotificationsModule();
  if (!mod) return false;
  const perm = await mod.requestPermissionsAsync();
  if (!perm.granted) return false;
  await mod.scheduleNotificationAsync({
    identifier,
    content: { title, body },
    trigger: {
      type: mod.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
    },
  });
  return true;
}

export async function cancelCoachNotification(identifier: string): Promise<boolean> {
  const mod = getNotificationsModule();
  if (!mod) return false;
  const scheduled = await mod.getAllScheduledNotificationsAsync();
  if (!scheduled.some((request) => request.identifier === identifier)) return false;
  await mod.cancelScheduledNotificationAsync(identifier);
  return true;
}
