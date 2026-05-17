import { DistrictSchedule, GarbageType } from "../../types";
import { ParseCalendarResult } from "../parseCalendar";
import presetData from "../presets/kawachinagano.json";

type KawachinaganoPreset = {
  municipality: string;
  sourceUrl: string;
  sourceNote: string;
  districts: DistrictSchedule[];
};

const preset = presetData as KawachinaganoPreset;

export function isKawachinaganoUrl(url: string): boolean {
  return /kawachinagano\.lg\.jp/i.test(url);
}

export function loadKawachinaganoPreset(_calendarUrl: string): ParseCalendarResult {
  const districts: DistrictSchedule[] = preset.districts.map((d) => ({
    id: d.id,
    name: d.name,
    types: d.types.map((t) => ({
      ...t,
      days: [...t.days],
    })) as GarbageType[],
  }));

  const first = districts[0];
  const types: ParseCalendarResult["types"] = [
    { id: "burnable", days: [], enabled: false },
    { id: "non-burnable", days: [], enabled: false },
    { id: "recycle", days: [], enabled: false },
    { id: "plastic", days: [], enabled: false },
  ];

  if (first) {
    for (const t of first.types) {
      const row = types.find((x) => x.id === t.id);
      if (row) {
        row.days = [...t.days];
        row.enabled = t.enabled;
      }
    }
  }

  return {
    areaName: preset.municipality,
    types,
    districts,
    selectedDistrictId: first?.id ?? "",
    warnings: [
      "ご指定のPDFは画像形式のため、市の公式データから「もえるごみ」の曜日を読み込みました。",
      preset.sourceNote,
      "プラ・ペットボトル・もえないごみは「第2・4○曜」などのため未設定。公式PDFでご確認ください。",
      `地区は ${districts.length} 件です。お住まいの町名を選んでください。`,
    ],
  };
}
