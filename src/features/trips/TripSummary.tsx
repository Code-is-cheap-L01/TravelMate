import Ionicons from '@expo/vector-icons/Ionicons'
import { StyleSheet, Text, View } from 'react-native'
import { colors, radius, spacing, typography } from '../../shared/theme'
import type { Stop } from '../../models'

export const statusLabel = { completed: 'Đã đến', planned: 'Sắp tới', skipped: 'Đã bỏ qua', in_progress: 'Đang đi' }

export function dateRange(start: string, end: string) {
  const format = (day: string) => day.split('-').reverse().join('/')
  return start === end ? format(start) : format(start) + ' – ' + format(end)
}

export function TripSummary({ label, title, detail, footer, metric }: {
  label: string; title: string; detail: string; footer: string; metric: string
}) {
  return <View style={s.hero}>
    <View pointerEvents="none" style={s.orbit} />
    <View style={s.line}>
      <Ionicons name="navigate" size={18} color={colors.onPrimary} />
      <Text style={s.label}>{label}</Text>
    </View>
    <Text style={s.title}>{title}</Text>
    <Text style={s.detail}>{detail}</Text>
    <View style={[s.line, s.footer]}>
      <Text style={s.meta}>{footer}</Text>
      <Text style={s.metric}>{metric}</Text>
    </View>
  </View>
}

export function StopRow({ title, status, detail }: { title: string; status: Stop['status']; detail?: string }) {
  const done = status === 'completed'
  return <View style={s.line}>
    <View style={[s.marker, done && s.done]}>
      <Ionicons name={done ? 'checkmark' : status === 'skipped' ? 'remove' : 'location-outline'}
        color={done ? colors.success : colors.primaryDark} size={20} />
    </View>
    <View style={{ flex: 1 }}>
      <Text style={s.name}>{title}</Text>
      <Text style={s.note}>{detail ? detail + ' · ' : ''}{statusLabel[status]}</Text>
    </View>
  </View>
}

const s = StyleSheet.create({
  orbit: { position: 'absolute', right: -54, top: -96, width: 192, height: 192,
    borderWidth: 30, borderColor: colors.highlight, borderRadius: radius.pill },
  hero: { overflow: 'hidden', backgroundColor: colors.primary, borderRadius: radius.xl, padding: spacing.lg, gap: spacing.sm },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  label: { ...typography.badge, color: colors.onPrimary, letterSpacing: 1, flexShrink: 1 },
  title: { ...typography.title, color: colors.onPrimary },
  detail: { ...typography.body, color: colors.onPrimaryMuted },
  footer: { flexWrap: 'wrap', justifyContent: 'space-between', marginTop: spacing.sm, paddingTop: spacing.md,
    borderTopWidth: 1, borderTopColor: colors.highlight },
  meta: { ...typography.caption, color: colors.onPrimary },
  metric: { ...typography.label, color: colors.onPrimary },
  marker: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft, borderRadius: radius.md },
  done: { backgroundColor: colors.successSoft },
  name: { ...typography.subtitle, color: colors.ink },
  note: { ...typography.caption, color: colors.muted },
})
