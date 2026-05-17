import { mergeLoadedSettings } from "./districts";
import { AppSettings } from "./types";

const PREFIX_V1 = "GOMI1:";
const PREFIX_V2 = "GOMI2:";

type SharePayloadV1 = Pick<
  AppSettings,
  "types" | "notifyMode" | "notifyHour" | "notifyMinute" | "areaName" | "calendarUrl"
>;

type SharePayloadV2 = Pick<
  AppSettings,
  | "areaName"
  | "calendarUrl"
  | "districts"
  | "selectedDistrictId"
  | "notifyMode"
  | "notifyHour"
  | "notifyMinute"
>;

export function settingsToShareCode(settings: AppSettings): string {
  if (settings.districts.length > 0) {
    const payload: SharePayloadV2 = {
      areaName: settings.areaName,
      calendarUrl: settings.calendarUrl,
      districts: settings.districts,
      selectedDistrictId: settings.selectedDistrictId,
      notifyMode: settings.notifyMode,
      notifyHour: settings.notifyHour,
      notifyMinute: settings.notifyMinute,
    };
    return PREFIX_V2 + encodeURIComponent(JSON.stringify(payload));
  }

  const payload: SharePayloadV1 = {
    areaName: settings.areaName,
    calendarUrl: settings.calendarUrl,
    types: settings.types,
    notifyMode: settings.notifyMode,
    notifyHour: settings.notifyHour,
    notifyMinute: settings.notifyMinute,
  };
  return PREFIX_V1 + encodeURIComponent(JSON.stringify(payload));
}

export function shareCodeToSettings(code: string): AppSettings | null {
  const trimmed = code.trim();

  if (trimmed.startsWith(PREFIX_V2)) {
    try {
      const json = decodeURIComponent(trimmed.slice(PREFIX_V2.length));
      const payload = JSON.parse(json) as SharePayloadV2;
      if (!payload.districts?.length) return null;
      return mergeLoadedSettings({
        areaName: payload.areaName ?? "",
        calendarUrl: payload.calendarUrl ?? "",
        districts: payload.districts,
        selectedDistrictId: payload.selectedDistrictId,
        notifyMode: payload.notifyMode === "morning" ? "morning" : "evening",
        notifyHour: typeof payload.notifyHour === "number" ? payload.notifyHour : 19,
        notifyMinute: typeof payload.notifyMinute === "number" ? payload.notifyMinute : 0,
      });
    } catch {
      return null;
    }
  }

  if (trimmed.startsWith(PREFIX_V1)) {
    try {
      const json = decodeURIComponent(trimmed.slice(PREFIX_V1.length));
      const payload = JSON.parse(json) as SharePayloadV1;
      if (!payload.types?.length) return null;
      return mergeLoadedSettings({
        areaName: payload.areaName ?? "",
        calendarUrl: payload.calendarUrl ?? "",
        types: payload.types,
        notifyMode: payload.notifyMode === "morning" ? "morning" : "evening",
        notifyHour: typeof payload.notifyHour === "number" ? payload.notifyHour : 19,
        notifyMinute: typeof payload.notifyMinute === "number" ? payload.notifyMinute : 0,
      });
    } catch {
      return null;
    }
  }

  return null;
}
