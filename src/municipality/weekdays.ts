import { Weekday } from "../types";

const DAY_CHAR: Record<string, Weekday> = {
  日: 0,
  月: 1,
  火: 2,
  水: 3,
  木: 4,
  金: 5,
  土: 6,
};

const DAY_WORD: Record<string, Weekday> = {
  日曜: 0,
  月曜: 1,
  火曜: 2,
  水曜: 3,
  木曜: 4,
  金曜: 5,
  土曜: 6,
};

/** テキストから収集曜日を抽出（毎週想定。第2火曜などは検出して警告用に返す） */
export function parseWeekdaysFromText(text: string): {
  days: Weekday[];
  hasComplexRule: boolean;
} {
  let hasComplexRule = false;
  if (/第\s*[1-5１-５一二三四五]/.test(text) || /隔週|週替|偶数|奇数/.test(text)) {
    hasComplexRule = true;
  }

  const days = new Set<Weekday>();

  for (const [word, d] of Object.entries(DAY_WORD)) {
    if (text.includes(word)) days.add(d);
  }

  const chunks = text.split(/[・、,\s／/|]+/).map((s) => s.trim());
  for (const chunk of chunks) {
    if (chunk.length === 1 && chunk in DAY_CHAR) {
      days.add(DAY_CHAR[chunk]);
    }
  }

  return { days: [...days].sort((a, b) => a - b), hasComplexRule };
}
