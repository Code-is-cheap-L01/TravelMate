import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../../constants/theme';
import { Button, Page } from '../shared/Primitives';

const choices = ['Lịch trình linh hoạt', 'Khám phá ẩm thực', 'Thiên nhiên & nghỉ dưỡng', 'Đi cùng bạn bè'];

export function SurveyScreen({ onDone }: { onDone: () => void }) {
  const [selected, setSelected] = useState<string[]>([]);

  function toggleChoice(choice: string) {
    setSelected((current) =>
      current.includes(choice)
        ? current.filter((item) => item !== choice)
        : [...current, choice],
    );
  }

  return (
    <Page>
      <Text style={styles.step}>BƯỚC 1 TRONG 2</Text>
      <Text style={styles.title}>Bạn thích kiểu du lịch nào?</Text>
      <Text style={styles.subtitle}>Chọn tất cả những điều phù hợp với bạn.</Text>
      <View style={styles.choices}>
        {choices.map((choice, index) => {
          const active = selected.includes(choice);
          return (
            <Pressable
              key={choice}
              onPress={() => toggleChoice(choice)}
              style={[styles.choice, active && styles.choiceActive]}
            >
              <Text style={styles.emoji}>{['🗺️', '🍜', '🌿', '👫'][index]}</Text>
              <Text style={[styles.choiceText, active && styles.choiceTextActive]}>{choice}</Text>
              <Text style={styles.check}>{active ? '✓' : '+'}</Text>
            </Pressable>
          );
        })}
      </View>
      <Button label="Tiếp tục" onPress={onDone} disabled={selected.length === 0} />
      <Text style={styles.note}>Khảo sát minh họa · lựa chọn chưa được lưu lên máy chủ</Text>
    </Page>
  );
}

const styles = StyleSheet.create({
  step: { color: colors.primary, fontSize: 11, fontWeight: '900', letterSpacing: 1.5 },
  title: { color: colors.ink, fontSize: 29, fontWeight: '900', lineHeight: 35, marginTop: 2 },
  subtitle: { color: colors.muted, fontSize: 14, lineHeight: 21, marginTop: -12 },
  choices: { gap: 12 },
  choice: { alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 16, borderWidth: 1, flexDirection: 'row', gap: 12, minHeight: 64, paddingHorizontal: 15 },
  choiceActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  emoji: { fontSize: 21 },
  choiceText: { color: colors.ink, flex: 1, fontSize: 14, fontWeight: '700' },
  choiceTextActive: { color: colors.primaryDark },
  check: { color: colors.primary, fontSize: 19, fontWeight: '800' },
  note: { color: colors.muted, fontSize: 11, textAlign: 'center' },
});
