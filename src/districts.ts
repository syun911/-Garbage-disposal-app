import { AppSettings, DEFAULT_SETTINGS, DistrictSchedule, GarbageType } from "./types";

export function cloneTypes(types: GarbageType[]): GarbageType[] {
  return types.map((t) => ({ ...t, days: [...t.days] }));
}

export function makeDistrictId(name: string, index: number): string {
  const slug = name
    .replace(/\s+/g, "")
    .replace(/[^\w\u3040-\u30ff\u4e00-\u9fff-]/g, "")
    .slice(0, 24);
  return `d-${index}-${slug || "area"}`;
}

/** 選択中の地区の曜日を types に反映 */
export function applyDistrictToSettings(
  settings: AppSettings,
  districtId: string
): AppSettings {
  const district = settings.districts.find((d) => d.id === districtId);
  if (!district) return settings;
  return {
    ...settings,
    selectedDistrictId: districtId,
    types: cloneTypes(district.types),
  };
}

export function settingsWithDistricts(
  base: Omit<AppSettings, "districts" | "selectedDistrictId">,
  districts: DistrictSchedule[],
  selectedDistrictId?: string
): AppSettings {
  if (districts.length === 0) {
    return { ...base, districts: [], selectedDistrictId: "" };
  }
  const selected =
    districts.find((d) => d.id === selectedDistrictId)?.id ?? districts[0].id;
  const district = districts.find((d) => d.id === selected)!;
  return {
    ...base,
    districts,
    selectedDistrictId: selected,
    types: cloneTypes(district.types),
  };
}

export function mergeLoadedSettings(parsed: Partial<AppSettings>): AppSettings {
  const base = {
    ...DEFAULT_SETTINGS,
    ...parsed,
    types: parsed.types?.length
      ? cloneTypes(parsed.types)
      : cloneTypes(DEFAULT_SETTINGS.types),
  };

  if (parsed.districts?.length) {
    return settingsWithDistricts(
      {
        areaName: base.areaName,
        calendarUrl: base.calendarUrl,
        types: base.types,
        notifyMode: base.notifyMode,
        notifyHour: base.notifyHour,
        notifyMinute: base.notifyMinute,
      },
      parsed.districts.map((d) => ({
        ...d,
        types: cloneTypes(d.types),
      })),
      parsed.selectedDistrictId
    );
  }

  return { ...base, districts: [], selectedDistrictId: "" };
}
