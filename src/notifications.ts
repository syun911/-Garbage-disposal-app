import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { AppSettings } from "./types";
import { getNotifyWeekday, jsDayToExpoWeekday } from "./schedule";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function requestNotificationPermission(): Promise<boolean> {
  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === "granted") return true;

  const { status } = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowSound: true, allowBadge: false },
  });
  return status === "granted";
}

export async function cancelAllScheduled(): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
}

export async function rescheduleAll(settings: AppSettings): Promise<void> {
  await cancelAllScheduled();

  const enabled = settings.types.filter((t) => t.enabled && t.days.length > 0);
  if (enabled.length === 0) return;

  for (const type of enabled) {
    for (const collectionDay of type.days) {
      const notifyWeekday = getNotifyWeekday(collectionDay, settings.notifyMode);
      const expoWeekday = jsDayToExpoWeekday(notifyWeekday);

      const isEveningBefore =
        settings.notifyMode === "evening" && notifyWeekday !== collectionDay;

      const title = isEveningBefore
        ? `明日は${type.label}の日です`
        : `今日は${type.label}の日です`;

      const body = isEveningBefore
        ? `${type.emoji} 忘れずにごみを出す準備をしましょう`
        : `${type.emoji} ごみを出す日です`;

      await Notifications.scheduleNotificationAsync({
        content: { title, body, sound: true },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
          weekday: expoWeekday,
          hour: settings.notifyHour,
          minute: settings.notifyMinute,
          repeats: true,
        },
      });
    }
  }
}

export async function sendTestNotification(): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    content: {
      title: "テスト通知",
      body: "ごみ出しリマインダーが動いています 🔔",
    },
    trigger: { seconds: 3 },
  });
}

export function getPermissionHint(): string {
  if (Platform.OS === "ios") {
    return "設定アプリ → 通知 → Expo Go（または本アプリ）で通知をオンにしてください。";
  }
  return "通知の許可をオンにしてください。";
}
