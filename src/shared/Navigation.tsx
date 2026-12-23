import Ionicons from '@expo/vector-icons/Ionicons'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { colors, radius, spacing, typography } from './theme'

export function PageHeading({ title, eyebrow, onProfile }: {
  title: string
  eyebrow: string
  onProfile?: () => void
}) {
  return <View style={s.row}>
    <View style={s.copy}>
      <Text style={s.eyebrow}>{eyebrow}</Text>
      <Text style={s.title}>{title}</Text>
    </View>
    {onProfile && <Pressable accessibilityLabel="Mở hồ sơ" accessibilityRole="button" onPress={onProfile} style={s.profile}>
      <Ionicons name="person-outline" size={22} color={colors.primaryDark} />
    </Pressable>}
  </View>
}

export function SegmentTabs({ labels, selected, onSelect }: {
  labels: string[]
  selected: number
  onSelect: (index: number) => void
}) {
  return <View style={s.tabs}>
    {labels.map((label, index) => (
      <Pressable key={index} accessibilityRole="tab" accessibilityState={{ selected: selected === index }}
        onPress={() => onSelect(index)} style={[s.tab, selected === index && s.active]}>
        <Text style={[s.tabText, selected === index && s.selected]}>{label}</Text>
      </Pressable>
    ))}
  </View>
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  copy: { flex: 1, gap: spacing.xs },
  eyebrow: { ...typography.badge, letterSpacing: 1, color: colors.primaryDark },
  title: { ...typography.title, color: colors.ink },
  profile: { width: 44, height: 44, backgroundColor: colors.primarySoft, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', padding: spacing.xs, marginHorizontal: spacing.lg, marginVertical: spacing.sm,
    backgroundColor: colors.primarySoft, borderRadius: radius.lg },
  tab: { flex: 1, minHeight: 44, justifyContent: 'center', paddingVertical: spacing.xs, borderRadius: radius.md },
  active: { backgroundColor: colors.surface },
  tabText: { ...typography.badge, textAlign: 'center', color: colors.muted },
  selected: { color: colors.primaryDark },
})
