import * as Clipboard from "expo-clipboard";
import * as Notifications from "expo-notifications";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { applyDistrictToSettings } from "./src/districts";
import { DistrictPicker } from "./src/DistrictPicker";
import { Onboarding } from "./src/Onboarding";
import {
  cancelAllScheduled,
  getPermissionHint,
  requestNotificationPermission,
  rescheduleAll,
  sendTestNotification,
} from "./src/notifications";
import {
  importFromMunicipalityUrl,
  isPdfUrl,
  normalizeCalendarUrl,
  PdfCalendarError,
} from "./src/municipality/fetchCalendar";
import { settingsWithDistricts } from "./src/districts";
import { applyParsedToTypes } from "./src/municipality/parseCalendar";
import { isKawachinaganoUrl } from "./src/municipality/parsers/kawachinagano";
import { formatDateLabel, getUpcomingDays } from "./src/schedule";
import { settingsToShareCode, shareCodeToSettings } from "./src/share";
import {
  isOnboardingDone,
  loadSettings,
  saveSettings,
  setOnboardingDone,
} from "./src/storage";
import {
  AppSettings,
  GarbageType,
  WEEKDAY_LABELS,
  Weekday,
} from "./src/types";

type Screen = "home" | "settings";

export default function App() {
  const [screen, setScreen] = useState<Screen>("home");
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [notifyOn, setNotifyOn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [onboardingVisible, setOnboardingVisible] = useState(false);
  const [onboardingStep, setOnboardingStep] = useState(0);
  const [importCode, setImportCode] = useState("");
  const [scheduledCount, setScheduledCount] = useState(0);
  const [calendarLoading, setCalendarLoading] = useState(false);

  const refreshNotificationState = useCallback(async () => {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const { status } = await Notifications.getPermissionsAsync();
    setScheduledCount(scheduled.length);
    setNotifyOn(status === "granted" && scheduled.length > 0);
  }, []);

  useEffect(() => {
    (async () => {
      const [s, done] = await Promise.all([loadSettings(), isOnboardingDone()]);
      setSettings(s);
      setOnboardingVisible(!done);
      await refreshNotificationState();
      setLoading(false);
    })();
  }, [refreshNotificationState]);

  const persist = useCallback(async (next: AppSettings) => {
    setSettings(next);
    await saveSettings(next);
  }, []);

  const enableNotifications = async () => {
    const ok = await requestNotificationPermission();
    if (!ok) {
      Alert.alert("通知がオフです", getPermissionHint());
      return false;
    }
    if (!settings) return false;
    await rescheduleAll(settings);
    await refreshNotificationState();
    Alert.alert("通知をオンにしました", "設定した曜日・時刻にリマインドします。");
    return true;
  };

  const disableNotifications = async () => {
    await cancelAllScheduled();
    await refreshNotificationState();
    Alert.alert("通知をオフにしました");
  };

  const toggleDay = (typeId: string, day: Weekday) => {
    if (!settings) return;
    const types = settings.types.map((t) => {
      if (t.id !== typeId) return t;
      const has = t.days.includes(day);
      const days = has ? t.days.filter((d) => d !== day) : [...t.days, day].sort();
      return { ...t, days: days as Weekday[] };
    });
    void persist({ ...settings, types });
  };

  const toggleTypeEnabled = (typeId: string, enabled: boolean) => {
    if (!settings) return;
    const types = settings.types.map((t) =>
      t.id === typeId ? { ...t, enabled } : t
    );
    void persist({ ...settings, types });
  };

  const applyNotificationSchedule = async () => {
    if (!settings) return;
    if (!notifyOn) {
      const ok = await enableNotifications();
      if (!ok) return;
    } else {
      await rescheduleAll(settings);
      Alert.alert("保存しました", "通知スケジュールを更新しました。");
    }
  };

  const finishOnboarding = async () => {
    await setOnboardingDone();
    setOnboardingVisible(false);
    setScreen("settings");
  };

  const copyShareCode = async () => {
    if (!settings) return;
    const code = settingsToShareCode(settings);
    await Clipboard.setStringAsync(code);
    Alert.alert(
      "コピーしました",
      "LINEやメールで仲間に送ってください。相手は設定画面で貼り付けます。"
    );
  };

  const formatTypesSummary = (types: GarbageType[]) =>
    types
      .filter((t) => t.enabled && t.days.length > 0)
      .map((t) => `${t.emoji} ${t.label}: ${t.days.map((d) => WEEKDAY_LABELS[d]).join("・")}`)
      .join("\n") || "（読み取れた曜日がありません）";

  const importFromCalendarUrl = async () => {
    if (!settings?.calendarUrl.trim()) {
      Alert.alert("URLを入力してください", "市町村のごみ収集ページのURLを貼り付けてください。");
      return;
    }
    setCalendarLoading(true);
    try {
      const result = await importFromMunicipalityUrl(settings.calendarUrl);
      const hasDistricts = (result.districts?.length ?? 0) > 0;
      const previewTypes = hasDistricts
        ? result.districts![0].types
        : applyParsedToTypes(settings.types, result.types);
      const summary = formatTypesSummary(previewTypes);
      const districtNote = hasDistricts
        ? `\n\n地区 ${result.districts!.length} 件（反映後に選べます）`
        : "";
      const warnText = result.warnings.length ? `\n\n※ ${result.warnings.join("\n")}` : "";

      Alert.alert(
        "読み込み結果",
        `${summary}${districtNote}${warnText}`,
        [
          { text: "キャンセル", style: "cancel" },
          {
            text: "反映する",
            onPress: () => {
              void (async () => {
                const base = {
                  areaName: result.areaName || settings.areaName,
                  calendarUrl: result.calendarUrl,
                  notifyMode: settings.notifyMode,
                  notifyHour: settings.notifyHour,
                  notifyMinute: settings.notifyMinute,
                  types: settings.types,
                };
                const next = hasDistricts
                  ? settingsWithDistricts(
                      base,
                      result.districts!,
                      result.selectedDistrictId ?? result.districts![0].id
                    )
                  : {
                      ...settings,
                      ...base,
                      types: applyParsedToTypes(settings.types, result.types),
                      districts: [],
                      selectedDistrictId: "",
                    };
                await persist(next);
                if (notifyOn) await rescheduleAll(next);
                Alert.alert(
                  "反映しました",
                  hasDistricts
                    ? "地区リストを読み込みました。お住まいの町名を選んでください。"
                    : "曜日を更新しました。合っていなければ手で直してください。"
                );
              })();
            },
          },
        ]
      );
    } catch (e) {
      if (e instanceof PdfCalendarError) {
        Alert.alert(
          "PDF形式のカレンダーです",
          "スマホではPDFの中身を自動では読めません。\n\n①「PDFを開く」で公式を確認\n②PCで scripts/pdf_to_gomi.py を実行\n③表示された共有コードを「設定を取り込む」に貼る",
          [
            { text: "閉じる", style: "cancel" },
            { text: "PDFを開く", onPress: () => void Linking.openURL(e.pdfUrl) },
          ]
        );
        return;
      }
      const msg = e instanceof Error ? e.message : "読み込みに失敗しました";
      Alert.alert(
        "読み込めませんでした",
        `${msg}\n\nHTMLのページ向けです。PDFの場合は下の「PDFを開く」を使ってください。`
      );
    } finally {
      setCalendarLoading(false);
    }
  };

  const selectDistrict = async (districtId: string) => {
    if (!settings) return;
    const next = applyDistrictToSettings(settings, districtId);
    await persist(next);
    if (notifyOn) await rescheduleAll(next);
  };

  const importFromCode = async () => {
    const imported = shareCodeToSettings(importCode);
    if (!imported) {
      Alert.alert(
        "読み込めませんでした",
        "GOMI1: または GOMI2: で始まる共有コードをそのまま貼り付けてください。"
      );
      return;
    }
    await persist(imported);
    setImportCode("");
    if (notifyOn) await rescheduleAll(imported);
    const districtMsg =
      imported.districts.length > 0
        ? `\n${imported.districts.length}地区を読み込みました。地区を選んでください。`
        : "";
    Alert.alert("取り込みました", `ごみの曜日と通知設定を反映しました。${districtMsg}`);
  };

  if (loading || !settings) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#2d6a4f" />
      </View>
    );
  }

  const upcoming = getUpcomingDays(settings, 7);
  const tomorrow = upcoming[1];
  const todayItems = upcoming[0].items;
  const isKawachinagano = isKawachinaganoUrl(settings.calendarUrl);
  const calendarIsPdf = isPdfUrl(settings.calendarUrl) && !isKawachinagano;

  const openCalendarDocument = async () => {
    try {
      const url = normalizeCalendarUrl(settings.calendarUrl);
      await Linking.openURL(url);
    } catch (e) {
      Alert.alert("URLを確認してください", e instanceof Error ? e.message : "");
    }
  };

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <Text style={styles.headerTitle}>ごみ出しリマインダー</Text>
        <Text style={styles.headerSub}>
          {settings.areaName ? settings.areaName : "プロトタイプ · Expo Go"}
        </Text>
        <View style={styles.tabs}>
          <Pressable
            style={[styles.tab, screen === "home" && styles.tabActive]}
            onPress={() => setScreen("home")}
          >
            <Text style={[styles.tabText, screen === "home" && styles.tabTextActive]}>
              ホーム
            </Text>
          </Pressable>
          <Pressable
            style={[styles.tab, screen === "settings" && styles.tabActive]}
            onPress={() => setScreen("settings")}
          >
            <Text style={[styles.tabText, screen === "settings" && styles.tabTextActive]}>
              設定
            </Text>
          </Pressable>
        </View>
      </View>

      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
        {screen === "home" ? (
          <>
            {settings.districts.length > 0 && (
              <View style={styles.card}>
                <DistrictPicker
                  districts={settings.districts}
                  selectedId={settings.selectedDistrictId}
                  onSelect={(id) => void selectDistrict(id)}
                />
              </View>
            )}

            <View style={styles.prototypeCard}>
              <Text style={styles.prototypeBadge}>PROTOTYPE v0.1</Text>
              <Text style={styles.prototypeTitle}>試用中 — まずは動くか確認</Text>
              <Text style={styles.prototypeStep}>① 設定で曜日を選ぶ</Text>
              <Text style={styles.prototypeStep}>② テスト通知が届くか</Text>
              <Text style={styles.prototypeStep}>③ ホームで通知をオン</Text>
            </View>

            <View style={styles.cardHighlight}>
              <Text style={styles.cardLabel}>明日のごみ</Text>
              {tomorrow.items.length === 0 ? (
                <Text style={styles.emptyText}>収集なし</Text>
              ) : (
                tomorrow.items.map((t) => (
                  <Text key={t.id} style={styles.highlightItem}>
                    {t.emoji} {t.label}
                  </Text>
                ))
              )}
              <Text style={styles.cardMeta}>{formatDateLabel(tomorrow.date)}</Text>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardLabel}>今日</Text>
              {todayItems.length === 0 ? (
                <Text style={styles.emptyText}>収集なし</Text>
              ) : (
                todayItems.map((t) => (
                  <Text key={t.id} style={styles.listItem}>
                    {t.emoji} {t.label}
                  </Text>
                ))
              )}
            </View>

            <View style={styles.card}>
              <Text style={styles.cardLabel}>今週の予定</Text>
              {upcoming.map((day) => (
                <View key={day.date.toISOString()} style={styles.weekRow}>
                  <Text style={styles.weekDate}>{formatDateLabel(day.date)}</Text>
                  <Text style={styles.weekItems}>
                    {day.items.length
                      ? day.items.map((t) => t.emoji).join(" ")
                      : "—"}
                  </Text>
                </View>
              ))}
            </View>

            <View style={styles.card}>
              <Text style={styles.cardLabel}>通知</Text>
              <View style={styles.rowBetween}>
                <Text style={styles.bodyText}>リマインド通知</Text>
                <Switch
                  value={notifyOn}
                  onValueChange={(v) => (v ? void enableNotifications() : void disableNotifications())}
                  trackColor={{ true: "#52b788" }}
                />
              </View>
              <Text style={styles.hint}>
                {notifyOn
                  ? `登録済み ${scheduledCount} 件 · 通知は「Expo Go」から届きます`
                  : "オンにすると、設定した時刻に通知が届きます。"}
              </Text>
            </View>
          </>
        ) : (
          <>
            <Text style={styles.sectionTitle}>職場・地域の名前</Text>
            <View style={styles.card}>
              <TextInput
                style={styles.textInput}
                placeholder="例：〇〇事業所"
                placeholderTextColor="#adb5bd"
                value={settings.areaName}
                onChangeText={(areaName) => void persist({ ...settings, areaName })}
              />
            </View>

            <Text style={styles.sectionTitle}>仲間と設定を共有</Text>
            <View style={styles.card}>
              <Text style={styles.hintInline}>
                1人が曜日を設定したら、コードをコピーして送るだけ。他の2人は貼り付けるだけで同じになります。
              </Text>
              <Pressable style={styles.primaryBtn} onPress={() => void copyShareCode()}>
                <Text style={styles.primaryBtnText}>共有コードをコピー</Text>
              </Pressable>
              <Text style={[styles.hintInline, { marginTop: 16 }]}>
                もらったコードを貼り付け
              </Text>
              <TextInput
                style={[styles.textInput, styles.codeInput]}
                placeholder="GOMI1:..."
                placeholderTextColor="#adb5bd"
                value={importCode}
                onChangeText={setImportCode}
                multiline
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Pressable
                style={[styles.secondaryBtnFilled, !importCode.trim() && styles.btnDisabled]}
                onPress={() => void importFromCode()}
                disabled={!importCode.trim()}
              >
                <Text style={styles.secondaryBtnFilledText}>設定を取り込む</Text>
              </Pressable>
            </View>

            <Text style={styles.sectionTitle}>市町村のごみカレンダー</Text>
            <View style={styles.card}>
              <Text style={styles.hintInline}>
                多くの市町村はPDFです。PDFのURLを貼って「公式PDFを開く」で確認し、曜日はPCスクリプトか手入力で設定します。
              </Text>
              <TextInput
                style={styles.textInput}
                placeholder="https://.../gomi.pdf または公式ページのURL"
                placeholderTextColor="#adb5bd"
                value={settings.calendarUrl}
                onChangeText={(calendarUrl) => void persist({ ...settings, calendarUrl })}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
              />
              {isKawachinagano ? (
                <>
                  <View style={styles.pdfNotice}>
                    <Text style={styles.pdfNoticeText}>
                      河内長野市のPDF（画像）に対応済みです。「地区データを読み込む」で町名一覧を入れられます。
                    </Text>
                  </View>
                  <Pressable
                    style={[
                      styles.primaryBtn,
                      (!settings.calendarUrl.trim() || calendarLoading) && styles.btnDisabled,
                    ]}
                    onPress={() => void importFromCalendarUrl()}
                    disabled={!settings.calendarUrl.trim() || calendarLoading}
                  >
                    {calendarLoading ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <Text style={styles.primaryBtnText}>河内長野市の地区データを読み込む</Text>
                    )}
                  </Pressable>
                  <Pressable
                    style={[styles.secondaryBtnFilled, { marginTop: 8 }]}
                    onPress={() => void openCalendarDocument()}
                  >
                    <Text style={styles.secondaryBtnFilledText}>公式PDFを開く</Text>
                  </Pressable>
                </>
              ) : calendarIsPdf ? (
                <>
                  <View style={styles.pdfNotice}>
                    <Text style={styles.pdfNoticeText}>
                      PDFを検出しました。アプリ内の自動読み込みは使えません（Expo Goの制限）。
                    </Text>
                  </View>
                  <Pressable
                    style={[
                      styles.primaryBtn,
                      !settings.calendarUrl.trim() && styles.btnDisabled,
                    ]}
                    onPress={() => void openCalendarDocument()}
                    disabled={!settings.calendarUrl.trim()}
                  >
                    <Text style={styles.primaryBtnText}>公式PDFを開く</Text>
                  </Pressable>
                  <Text style={[styles.hintInline, { marginTop: 12 }]}>
                    PCで一度だけ:{"\n"}
                    pip install pypdf{"\n"}
                    python scripts/pdf_to_gomi.py 「PDFのURL」{"\n"}
                    → 出た GOMI2 コードを「設定を取り込む」へ
                  </Text>
                </>
              ) : (
                <>
                  <Pressable
                    style={[
                      styles.secondaryBtnFilled,
                      !settings.calendarUrl.trim() && styles.btnDisabled,
                    ]}
                    onPress={() => void openCalendarDocument()}
                    disabled={!settings.calendarUrl.trim()}
                  >
                    <Text style={styles.secondaryBtnFilledText}>ページをブラウザで開く</Text>
                  </Pressable>
                  <Pressable
                    style={[
                      styles.primaryBtn,
                      { marginTop: 8 },
                      (!settings.calendarUrl.trim() || calendarLoading) && styles.btnDisabled,
                    ]}
                    onPress={() => void importFromCalendarUrl()}
                    disabled={!settings.calendarUrl.trim() || calendarLoading}
                  >
                    {calendarLoading ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <Text style={styles.primaryBtnText}>HTMLから読み込む（試す）</Text>
                    )}
                  </Pressable>
                </>
              )}
            </View>

            {settings.districts.length > 0 && (
              <View style={styles.card}>
                <DistrictPicker
                  districts={settings.districts}
                  selectedId={settings.selectedDistrictId}
                  onSelect={(id) => void selectDistrict(id)}
                />
              </View>
            )}

            <Text style={styles.sectionTitle}>ごみの種類と曜日</Text>
            <Text style={styles.hint}>
              PDFから取り込んだあとは地区を選ぶと曜日が切り替わります。合わない場合は手で直せます。
            </Text>

            {settings.types.map((type) => (
              <TypeEditor
                key={type.id}
                type={type}
                onToggleDay={(d) => toggleDay(type.id, d)}
                onToggleEnabled={(e) => toggleTypeEnabled(type.id, e)}
              />
            ))}

            <Text style={styles.sectionTitle}>通知のタイミング</Text>
            <View style={styles.card}>
              <Pressable
                style={[
                  styles.modeBtn,
                  settings.notifyMode === "evening" && styles.modeBtnActive,
                ]}
                onPress={() => void persist({ ...settings, notifyMode: "evening" })}
              >
                <Text
                  style={[
                    styles.modeBtnText,
                    settings.notifyMode === "evening" && styles.modeBtnTextActive,
                  ]}
                >
                  前日の夜（おすすめ）
                </Text>
              </Pressable>
              <Pressable
                style={[
                  styles.modeBtn,
                  settings.notifyMode === "morning" && styles.modeBtnActive,
                ]}
                onPress={() => void persist({ ...settings, notifyMode: "morning" })}
              >
                <Text
                  style={[
                    styles.modeBtnText,
                    settings.notifyMode === "morning" && styles.modeBtnTextActive,
                  ]}
                >
                  当日の朝
                </Text>
              </Pressable>

              <Text style={styles.timeLabel}>
                通知時刻: {settings.notifyHour}:{String(settings.notifyMinute).padStart(2, "0")}
              </Text>
              <View style={styles.timeRow}>
                {[18, 19, 20, 7, 8].map((h) => (
                  <Pressable
                    key={h}
                    style={[
                      styles.timeChip,
                      settings.notifyHour === h && styles.timeChipActive,
                    ]}
                    onPress={() => void persist({ ...settings, notifyHour: h })}
                  >
                    <Text
                      style={[
                        styles.timeChipText,
                        settings.notifyHour === h && styles.timeChipTextActive,
                      ]}
                    >
                      {h}時
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <Pressable style={styles.primaryBtn} onPress={() => void applyNotificationSchedule()}>
              <Text style={styles.primaryBtnText}>設定を保存して通知を更新</Text>
            </Pressable>

            <Pressable
              style={styles.secondaryBtn}
              onPress={() => void sendTestNotification()}
            >
              <Text style={styles.secondaryBtnText}>3秒後にテスト通知</Text>
            </Pressable>
          </>
        )}
      </ScrollView>

      <Onboarding
        visible={onboardingVisible}
        step={onboardingStep}
        onNext={() => {
          if (onboardingStep >= 3) void finishOnboarding();
          else setOnboardingStep((s) => s + 1);
        }}
        onSkip={() => void finishOnboarding()}
      />
    </View>
  );
}

function TypeEditor({
  type,
  onToggleDay,
  onToggleEnabled,
}: {
  type: GarbageType;
  onToggleDay: (d: Weekday) => void;
  onToggleEnabled: (e: boolean) => void;
}) {
  return (
    <View style={[styles.card, !type.enabled && styles.cardDisabled]}>
      <View style={styles.rowBetween}>
        <Text style={styles.typeTitle}>
          {type.emoji} {type.label}
        </Text>
        <Switch
          value={type.enabled}
          onValueChange={onToggleEnabled}
          trackColor={{ true: "#52b788" }}
        />
      </View>
      <View style={styles.dayRow}>
        {([0, 1, 2, 3, 4, 5, 6] as Weekday[]).map((d) => {
          const selected = type.days.includes(d);
          return (
            <Pressable
              key={d}
              style={[styles.dayChip, selected && styles.dayChipActive]}
              onPress={() => onToggleDay(d)}
              disabled={!type.enabled}
            >
              <Text style={[styles.dayChipText, selected && styles.dayChipTextActive]}>
                {WEEKDAY_LABELS[d]}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#f0f7f4" },
  centered: { flex: 1, justifyContent: "center", alignItems: "center" },
  header: {
    backgroundColor: "#2d6a4f",
    paddingTop: 56,
    paddingBottom: 16,
    paddingHorizontal: 20,
  },
  headerTitle: { fontSize: 22, fontWeight: "700", color: "#fff" },
  headerSub: { fontSize: 13, color: "#b7e4c7", marginTop: 4 },
  tabs: { flexDirection: "row", marginTop: 16, gap: 8 },
  tab: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.15)",
  },
  tabActive: { backgroundColor: "#fff" },
  tabText: { color: "#d8f3dc", fontWeight: "600" },
  tabTextActive: { color: "#2d6a4f" },
  body: { flex: 1 },
  bodyContent: { padding: 16, paddingBottom: 40 },
  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  cardHighlight: {
    backgroundColor: "#d8f3dc",
    borderRadius: 16,
    padding: 20,
    marginBottom: 12,
    borderWidth: 2,
    borderColor: "#52b788",
  },
  cardDisabled: { opacity: 0.55 },
  cardLabel: { fontSize: 13, color: "#52796f", fontWeight: "600", marginBottom: 8 },
  cardMeta: { fontSize: 12, color: "#52796f", marginTop: 8 },
  highlightItem: { fontSize: 20, fontWeight: "700", color: "#1b4332", marginVertical: 2 },
  emptyText: { fontSize: 16, color: "#84a98c" },
  listItem: { fontSize: 17, color: "#1b4332", marginVertical: 2 },
  weekRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#e9ecef",
  },
  weekDate: { fontSize: 14, color: "#495057" },
  weekItems: { fontSize: 16 },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1b4332",
    marginTop: 8,
    marginBottom: 8,
  },
  hint: { fontSize: 13, color: "#6c757d", marginBottom: 12, lineHeight: 20 },
  bodyText: { fontSize: 16, color: "#212529" },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  typeTitle: { fontSize: 17, fontWeight: "600", color: "#1b4332" },
  dayRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  dayChip: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#e9ecef",
    justifyContent: "center",
    alignItems: "center",
  },
  dayChipActive: { backgroundColor: "#2d6a4f" },
  dayChipText: { fontWeight: "600", color: "#495057" },
  dayChipTextActive: { color: "#fff" },
  modeBtn: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "#e9ecef",
    marginBottom: 8,
  },
  modeBtnActive: { borderColor: "#2d6a4f", backgroundColor: "#f0f7f4" },
  modeBtnText: { textAlign: "center", fontWeight: "600", color: "#6c757d" },
  modeBtnTextActive: { color: "#2d6a4f" },
  timeLabel: { marginTop: 12, marginBottom: 8, color: "#495057", fontWeight: "600" },
  timeRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  timeChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: "#e9ecef",
  },
  timeChipActive: { backgroundColor: "#2d6a4f" },
  timeChipText: { fontWeight: "600", color: "#495057" },
  timeChipTextActive: { color: "#fff" },
  primaryBtn: {
    backgroundColor: "#2d6a4f",
    padding: 16,
    borderRadius: 14,
    alignItems: "center",
    marginTop: 8,
  },
  primaryBtnText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  secondaryBtn: {
    padding: 14,
    alignItems: "center",
    marginTop: 8,
  },
  secondaryBtnText: { color: "#2d6a4f", fontWeight: "600" },
  textInput: {
    borderWidth: 1,
    borderColor: "#dee2e6",
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    color: "#212529",
    backgroundColor: "#f8f9fa",
  },
  codeInput: { minHeight: 80, textAlignVertical: "top", marginTop: 8 },
  hintInline: { fontSize: 13, color: "#6c757d", lineHeight: 20, marginBottom: 12 },
  secondaryBtnFilled: {
    backgroundColor: "#40916c",
    padding: 14,
    borderRadius: 14,
    alignItems: "center",
    marginTop: 8,
  },
  secondaryBtnFilledText: { color: "#fff", fontWeight: "700" },
  btnDisabled: { opacity: 0.45 },
  prototypeCard: {
    backgroundColor: "#fff3cd",
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#ffc107",
  },
  prototypeBadge: {
    fontSize: 11,
    fontWeight: "800",
    color: "#856404",
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  prototypeTitle: { fontSize: 15, fontWeight: "700", color: "#533f03", marginBottom: 8 },
  prototypeStep: { fontSize: 13, color: "#664d03", lineHeight: 20 },
  pdfNotice: {
    backgroundColor: "#e7f5ff",
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#74c0fc",
  },
  pdfNoticeText: { fontSize: 13, color: "#1864ab", lineHeight: 20 },
});
