import { useAccount } from '../../store/AccountProvider'
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, spacing, radius, typography } from '../../shared/theme';
import { Button, Page } from '../../shared/Primitives';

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
      <Text style={styles.step}>{account ? 'SỞ THÍCH' : 'BƯỚC 1 TRONG 2'}</Text>
      <Text style={styles.title}>Bạn thích kiểu du lịch nào?</Text>
      <Text style={styles.subtitle}>Chọn tất cả những điều phù hợp với bạn.</Text>
      <View style={styles.choices}>
        {choices.map((choice, index) => {
          const active = selected.includes(choice);
          return (
            <Pressable
              key={choice}
              accessibilityRole="checkbox" accessibilityState={{ checked: active }}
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
  step: { color: colors.primary, ...typography.badge, letterSpacing: 1.5 },
  title: { color: colors.ink, ...typography.headline, marginTop: spacing.xxs },
  subtitle: { color: colors.muted, ...typography.body, marginTop: -spacing.md },
  choices: { gap: spacing.md },
  choice: { alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.lg, borderWidth: 1, flexDirection: 'row', gap: spacing.md, minHeight: 60, paddingVertical: spacing.sm, paddingHorizontal: spacing.lg },
  choiceActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  emoji: { fontSize: 21 },
  choiceText: { color: colors.ink, flex: 1, ...typography.label },
  choiceTextActive: { color: colors.primaryDark },
  check: { color: colors.primary, ...typography.section },
  note: { color: colors.muted, ...typography.caption, textAlign: 'center' },
});
