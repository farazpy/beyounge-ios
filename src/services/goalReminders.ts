import * as Notifications from 'expo-notifications';
import { UserProfile } from '../types/models';

type ReminderKind = 'water' | 'meal' | 'protein' | 'steps';
type ReminderResult = { scheduled: number; needsPermission: boolean };

let reminderWrites: Promise<unknown> = Promise.resolve();

const reminderCopy: Record<ReminderKind, { title: string; body: (name: string) => string }> = {
  water: { title: 'Drink Water! 💧', body: (name) => `Hello ${name}, have a glass of water to stay hydrated.` },
  meal: { title: 'Time for a Meal! 🍱', body: (name) => `Hello ${name}, log a meal and fuel your goals.` },
  protein: { title: 'Log your Protein! 🍗', body: (name) => `Hello ${name}, support recovery by logging your protein.` },
  steps: { title: 'Time for Steps! 🚶', body: (name) => `Hello ${name}, take a quick walk to hit your steps.` },
};

function serializeReminderWrite<T>(operation: () => Promise<T>): Promise<T> {
  const next = reminderWrites.then(operation, operation) as Promise<T>;
  reminderWrites = next.then(() => undefined, () => undefined);
  return next;
}

async function cancelGoalReminders(uid?: string): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const owned = scheduled.filter((item) => {
    const data = item.content.data as { beyoungeReminder?: unknown; ownerUid?: unknown } | undefined;
    return data?.beyoungeReminder === 'goal' && (!uid || data.ownerUid === uid);
  });
  await Promise.all(owned.map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier)));
}

export async function clearGoalReminders(uid: string): Promise<void> {
  if (!uid) return;
  return serializeReminderWrite(() => cancelGoalReminders(uid));
}

export async function requestGoalReminderPermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

export async function syncGoalReminders(profile: UserProfile): Promise<ReminderResult> {
  return serializeReminderWrite(async () => {
    const uid = String(profile.uid || '');
    if (!uid) return { scheduled: 0, needsPermission: false };
    // A device has one active Beyounge account. Clear stale reminders left by
    // a previous account before scheduling the current profile.
    await cancelGoalReminders();

    const configured: [ReminderKind, number][] = [
      ['water', Number(profile.waterReminderInterval || 0)],
      ['meal', Number(profile.caloriesReminderInterval || 0)],
      ['protein', Number(profile.proteinReminderInterval || 0)],
      ['steps', Number(profile.stepsReminderInterval || 0)],
    ];
    const active = configured.filter(([, hours]) => [1, 2, 4].includes(hours));
    if (!profile.voiceRemindersEnabled || active.length === 0) return { scheduled: 0, needsPermission: false };

    const permission = await Notifications.getPermissionsAsync();
    if (!permission.granted) return { scheduled: 0, needsPermission: true };

    const displayName = profile.displayName || profile.username || 'friend';
    await Promise.all(active.map(([kind, hours]) => {
      const copy = reminderCopy[kind];
      return Notifications.scheduleNotificationAsync({
        content: {
          title: copy.title,
          body: copy.body(displayName),
          sound: 'default',
          data: { beyoungeReminder: 'goal', ownerUid: uid, kind },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: hours * 60 * 60,
          repeats: true,
        },
      });
    }));
    return { scheduled: active.length, needsPermission: false };
  });
}
