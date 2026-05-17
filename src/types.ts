/** 0=日曜 … 6=土曜（JavaScript の getDay と同じ） */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type GarbageType = {
  id: string;
  label: string;
  emoji: string;
  /** 収集曜日（複数可） */
  days: Weekday[];
  enabled: boolean;
};

/** PDFなどから読み込んだ地区ごとのスケジュール */
export type DistrictSchedule = {
  id: string;
  name: string;
  types: GarbageType[];
};

export type AppSettings = {
  /** 職場名など（ホームに表示） */
  areaName: string;
  /** 市町村のごみカレンダー（PDF URL など） */
  calendarUrl: string;
  /** 地区一覧（PDF取込時）。空なら types のみ */
  districts: DistrictSchedule[];
  /** 現在選択中の地区 */
  selectedDistrictId: string;
  types: GarbageType[];
  notifyMode: "morning" | "evening";
  notifyHour: number;
  notifyMinute: number;
};

export const WEEKDAY_LABELS = ["日", "月", "火", "水", "木", "金", "土"] as const;

export const DEFAULT_SETTINGS: AppSettings = {
  areaName: "",
  calendarUrl: "",
  districts: [],
  selectedDistrictId: "",
  types: [
    { id: "burnable", label: "燃やすごみ", emoji: "🔥", days: [1, 4], enabled: true },
    { id: "non-burnable", label: "燃やさないごみ", emoji: "📦", days: [2], enabled: true },
    { id: "recycle", label: "資源ごみ", emoji: "♻️", days: [3], enabled: true },
    { id: "plastic", label: "プラスチック", emoji: "🧴", days: [5], enabled: false },
  ],
  notifyMode: "evening",
  notifyHour: 19,
  notifyMinute: 0,
};
