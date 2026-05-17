import { Modal, Pressable, StyleSheet, Text, View } from "react-native";

const STEPS = [
  {
    title: "プロトタイプ版へようこそ",
    body: "まずは職場の3人で試す段階です。ごみの収集曜日を登録すると、前日の夜などに通知でお知らせします。",
  },
  {
    title: "① 曜日を設定",
    body: "設定タブで、燃やすごみ・資源ごみなどの収集曜日を選びます。市区町村のカレンダーに合わせてください。",
  },
  {
    title: "② 仲間と共有",
    body: "1人が設定したら「共有コード」をコピー。LINEなどで送って、他の人が貼り付けるだけで同じ設定になります。",
  },
  {
    title: "③ 通知をオン",
    body: "設定を保存 → ホームで通知をオン。テスト通知で届くか確認しましょう。",
  },
] as const;

type Props = {
  visible: boolean;
  step: number;
  onNext: () => void;
  onSkip: () => void;
};

export function Onboarding({ visible, step, onNext, onSkip }: Props) {
  const current = STEPS[step];
  const isLast = step === STEPS.length - 1;

  return (
    <Modal visible={visible} animationType="fade" transparent>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.step}>
            {step + 1} / {STEPS.length}
          </Text>
          <Text style={styles.title}>{current.title}</Text>
          <Text style={styles.body}>{current.body}</Text>
          <Pressable style={styles.primaryBtn} onPress={onNext}>
            <Text style={styles.primaryBtnText}>{isLast ? "はじめる" : "次へ"}</Text>
          </Pressable>
          {!isLast && (
            <Pressable style={styles.skipBtn} onPress={onSkip}>
              <Text style={styles.skipBtnText}>スキップ</Text>
            </Pressable>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    padding: 24,
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 24,
  },
  step: { fontSize: 13, color: "#52796f", fontWeight: "600", marginBottom: 8 },
  title: { fontSize: 20, fontWeight: "700", color: "#1b4332", marginBottom: 12 },
  body: { fontSize: 15, color: "#495057", lineHeight: 24, marginBottom: 24 },
  primaryBtn: {
    backgroundColor: "#2d6a4f",
    padding: 16,
    borderRadius: 14,
    alignItems: "center",
  },
  primaryBtnText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  skipBtn: { marginTop: 12, alignItems: "center", padding: 8 },
  skipBtnText: { color: "#6c757d", fontWeight: "600" },
});
