import { useAccount } from '../../store/AccountProvider'
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, spacing, radius, typography } from '../../shared/theme';
import { Button, Page, ProgressBar } from '../../shared/pilot';
import Ionicons from '@expo/vector-icons/Ionicons';
const symbols = ['map-outline', 'restaurant-outline', 'leaf-outline', 'people-outline'] as const;

const choices = ['Lịch trình linh hoạt', 'Khám phá ẩm thực', 'Thiên nhiên & nghỉ dưỡng', 'Đi cùng bạn bè'];

export function SurveyScreen({ onDone }: { onDone: (choices: string[]) => void }) {
  const account = useAccount()
  const [selected, setSelected] = useState<string[]>(account?.engine.store.getState().data?.interests ?? [])
  const [error, setError] = useState(false)

  function toggleChoice(choice: string) {
    setSelected((current) =>
      current.includes(choice)
        ? current.filter((item) => item !== choice)
        : [...current, choice],
    );
  }

  return (
    <Page>
      {!account && <View style={{ gap: spacing.sm }}>
        <Text style={styles.step}>Bước 1 trong 2</Text>
        <ProgressBar label="Thiết lập tài khoản" value={1} total={2} />
      </View>}
      <Text style={styles.title}>Bạn thích kiểu du lịch nào?</Text>
      <Text style={styles.subtitle}>Chọn tất cả những điều phù hợp với bạn.</Text>
      <View style={styles.choices}>
        {choices.map((choice, index) => {
          const active = selected.includes(choice);
          return (
            <Pressable
              key={choice}
              accessibilityRole="checkbox" aria-checked={active} accessibilityLabel={choice}
              onPress={() => toggleChoice(choice)}
              style={[styles.choice, active && styles.choiceActive]}
            >
              <Ionicons name={symbols[index]} color={active ? colors.primaryDark : colors.secondary} size={22} />
              <Text style={[styles.choiceText, active && styles.choiceTextActive]}>{choice}</Text>
              <Ionicons name={active ? 'checkmark-circle' : 'ellipse-outline'} color={active ? colors.primary : colors.muted} size={22} />
            </Pressable>
          );
        })}
      </View>
      <Button label={account ? 'Lưu sở thích' : 'Tiếp tục'} onPress={async () => {
        try {
          if (account) await account.engine.preferences({ interests: selected })
          onDone(selected)
        } catch { setError(true) }
      }} disabled={selected.length === 0} />
      <Text style={styles.note}>{error ? 'Không lưu được sở thích.' : 'Sở thích được lưu trên thiết bị theo tài khoản.'}</Text>
    </Page>
  );
}

const styles = StyleSheet.create({
  step: { color: colors.primary, ...typography.label },
  title: { color: colors.ink, ...typography.title, marginTop: spacing.xxs },
  subtitle: { color: colors.muted, ...typography.body, marginTop: -spacing.md },
  choices: { gap: spacing.md },
  choice: { alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.lg, borderWidth: 1, flexDirection: 'row', gap: spacing.md, minHeight: 60, paddingVertical: spacing.sm, paddingHorizontal: spacing.lg },
  choiceActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  choiceText: { color: colors.ink, flex: 1, ...typography.label },
  choiceTextActive: { color: colors.primaryDark },
  note: { color: colors.muted, ...typography.caption, textAlign: 'center' },
});
