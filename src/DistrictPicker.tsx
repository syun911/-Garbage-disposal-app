import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { DistrictSchedule } from "./types";

type Props = {
  districts: DistrictSchedule[];
  selectedId: string;
  onSelect: (id: string) => void;
};

export function DistrictPicker({ districts, selectedId, onSelect }: Props) {
  if (districts.length === 0) return null;

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>地区を選択（PDFの区分）</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.scroll}>
        {districts.map((d) => {
          const active = d.id === selectedId;
          return (
            <Pressable
              key={d.id}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => onSelect(d.id)}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{d.name}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <Text style={styles.hint}>選ぶとごみの曜日がその地区用に切り替わります</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 12 },
  label: { fontSize: 14, fontWeight: "700", color: "#1b4332", marginBottom: 8 },
  scroll: { flexGrow: 0 },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: "#e9ecef",
    marginRight: 8,
  },
  chipActive: { backgroundColor: "#2d6a4f" },
  chipText: { fontWeight: "600", color: "#495057" },
  chipTextActive: { color: "#fff" },
  hint: { fontSize: 12, color: "#6c757d", marginTop: 8 },
});
