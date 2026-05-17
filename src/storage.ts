import AsyncStorage from "@react-native-async-storage/async-storage";
import { mergeLoadedSettings } from "./districts";
import { AppSettings, DEFAULT_SETTINGS } from "./types";

const STORAGE_KEY = "@gomi_notify_settings_v1";
const ONBOARDING_KEY = "@gomi_notify_onboarding_done";

export async function isOnboardingDone(): Promise<boolean> {
  return (await AsyncStorage.getItem(ONBOARDING_KEY)) === "1";
}

export async function setOnboardingDone(): Promise<void> {
  await AsyncStorage.setItem(ONBOARDING_KEY, "1");
}

export async function loadSettings(): Promise<AppSettings> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return mergeLoadedSettings({});
    const parsed = JSON.parse(raw) as AppSettings;
    return mergeLoadedSettings(parsed);
  } catch {
    return mergeLoadedSettings({});
  }
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}
