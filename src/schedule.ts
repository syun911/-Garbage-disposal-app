import { AppSettings, GarbageType, WEEKDAY_LABELS, Weekday } from "./types";

export type DayInfo = {
  date: Date;
  weekday: Weekday;
  items: GarbageType[];
};

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function getCollectionsForWeekday(
  settings: AppSettings,
  weekday: Weekday
): GarbageType[] {
  return settings.types.filter((t) => t.enabled && t.days.includes(weekday));
}

export function getUpcomingDays(settings: AppSettings, count = 7): DayInfo[] {
  const today = startOfDay(new Date());
  const result: DayInfo[] = [];

  for (let i = 0; i < count; i++) {
    const date = new Date(today);
    date.setDate(today.getDate() + i);
    const weekday = date.getDay() as Weekday;
    const items = getCollectionsForWeekday(settings, weekday);
    result.push({ date, weekday, items });
  }
  return result;
}

export function formatDateLabel(date: Date, base: Date = new Date()): string {
  const b = startOfDay(base);
  const d = startOfDay(date);
  const diff = Math.round((d.getTime() - b.getTime()) / 86400000);

  const m = date.getMonth() + 1;
  const day = date.getDate();
  const w = WEEKDAY_LABELS[date.getDay() as Weekday];

  if (diff === 0) return `今日（${m}/${day}・${w}）`;
  if (diff === 1) return `明日（${m}/${day}・${w}）`;
  return `${m}/${day}（${w}）`;
}

/** expo-notifications の weekday: 1=日曜 … 7=土曜 */
export function jsDayToExpoWeekday(jsDay: Weekday): number {
  return jsDay + 1;
}

/** 通知を鳴らす曜日（収集の前日 or 当日） */
export function getNotifyWeekday(collectionDay: Weekday, mode: AppSettings["notifyMode"]): Weekday {
  if (mode === "morning") return collectionDay;
  return ((collectionDay + 6) % 7) as Weekday;
}
