import { DistrictSchedule, GarbageType, Weekday } from "../types";
import { parseWeekdaysFromText } from "./weekdays";

export type ParsedTypeUpdate = {
  id: string;
  days: Weekday[];
  enabled: boolean;
};

export type ParseCalendarResult = {
  areaName?: string;
  types: ParsedTypeUpdate[];
  warnings: string[];
  districts?: DistrictSchedule[];
  selectedDistrictId?: string;
};

type CategoryRule = {
  id: string;
  patterns: RegExp[];
};

const CATEGORIES: CategoryRule[] = [
  { id: "burnable", patterns: [/燃やす/, /可燃/, /もやす/, /燃えるごみ/, /収集.*燃/] },
  {
    id: "non-burnable",
    patterns: [/燃やさない/, /不燃/, /金属・陶磁器/, /金属.*陶磁/],
  },
  {
    id: "recycle",
    patterns: [/資源/, /びん・?缶/, /缶・?びん/, /ペットボトル/, /古紙/, /古布/],
  },
  { id: "plastic", patterns: [/プラスチック/, /プラ製?容器/, /包装プラ/, /^プラ[^ス]/] },
];

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "\n")
    .replace(/<style[\s\S]*?<\/style>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/tr>/gi, "\n")
    .replace(/<\/td>/gi, " ")
    .replace(/<[^>]+>/g, "\n")
    .replace(/&nbsp;/g, " ")
    .replace(/&[a-z]+;/gi, " ")
    .replace(/\r/g, "")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

function extractTitle(html: string): string | undefined {
  const og = html.match(/property=["']og:site_name["'][^>]*content=["']([^"']+)["']/i);
  if (og?.[1]) return og[1].trim();

  const title = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  if (!title?.[1]) return undefined;

  return title[1]
    .replace(/\s*[\|｜\-–—].*$/, "")
    .replace(/ごみ|ゴミ|収集|カレンダー|日程/g, "")
    .trim();
}

function lineMatchesCategory(line: string, rule: CategoryRule): boolean {
  return rule.patterns.some((p) => p.test(line));
}

/** 市町村ページの HTML からごみ種別ごとの曜日を推測 */
export function parseCalendarHtml(html: string, pageUrl: string): ParseCalendarResult {
  const text = stripHtml(html);
  const lines = text.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);

  const warnings: string[] = [];
  const found = new Map<string, Weekday[]>();
  let complexAny = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const rule of CATEGORIES) {
      if (!lineMatchesCategory(line, rule)) continue;

      const block = [line, lines[i + 1] ?? "", lines[i + 2] ?? ""].join(" ");
      const { days, hasComplexRule } = parseWeekdaysFromText(block);
      if (hasComplexRule) complexAny = true;
      if (days.length === 0) continue;

      const prev = found.get(rule.id) ?? [];
      found.set(rule.id, [...new Set([...prev, ...days])].sort((a, b) => a - b));
    }
  }

  if (complexAny) {
    warnings.push(
      "「第2・第4火曜」などの複雑な日程は自動では入れられません。読み込み後に手で直してください。"
    );
  }

  if (found.size === 0) {
    warnings.push(
      "ページから曜日を読み取れませんでした。表形式の別ページか、手動設定をお試しください。"
    );
  }

  const host = tryHost(pageUrl);
  if (host) warnings.push(`読み込み元: ${host}`);

  const types: ParsedTypeUpdate[] = CATEGORIES.map((c) => ({
    id: c.id,
    days: found.get(c.id) ?? [],
    enabled: (found.get(c.id)?.length ?? 0) > 0,
  }));

  return {
    areaName: extractTitle(html),
    types,
    warnings,
  };
}

function tryHost(url: string): string | undefined {
  try {
    return new URL(url).hostname;
  } catch {
    return undefined;
  }
}

export function applyParsedToTypes(
  current: GarbageType[],
  parsed: ParsedTypeUpdate[]
): GarbageType[] {
  return current.map((t) => {
    const hit = parsed.find((p) => p.id === t.id);
    if (!hit || hit.days.length === 0) return t;
    return { ...t, days: hit.days, enabled: true };
  });
}
