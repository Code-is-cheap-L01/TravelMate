import type { ComponentProps, ReactNode } from 'react'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import { pilotTheme as t } from '../pilotTheme'
import { Icon } from './Controls'

type Tone = keyof typeof t.feedback
type IconName = ComponentProps<typeof Icon>['name']
const statusIcons = { info: 'info', warning: 'warning', error: 'error', success: 'success' } as const

// The caller supplies the actual sync/operation state and any permitted actions.
export function StatusMessage({ message, tone = 'info', icon = statusIcons[tone], busy = false, children }: {
  message: string
  tone?: Tone
  icon?: IconName
  busy?: boolean
  children?: ReactNode
}) {
  const { foreground, background } = t.feedback[tone]
  return <View style={[s.message, { backgroundColor: background }]}>
    <View style={s.row}>
      {busy ? <ActivityIndicator size="small" color={foreground} /> : <Icon name={icon} color={foreground} />}
      <Text accessibilityRole={tone === 'error' ? 'alert' : undefined}
        accessibilityLiveRegion="polite" aria-busy={busy}
        style={[s.messageText, { color: foreground }]}>{message}</Text>
    </View>
    {children}
  </View>
}

export function StatusTag({ label, tone }: { label: string; tone: Tone }) {
  const { foreground, background } = t.feedback[tone]
  return <Text style={[s.tag, { color: foreground, backgroundColor: background }]}>{label}</Text>
}

export function ProgressBar({ label, value, total }: { label: string; value: number; total: number }) {
  if (!Number.isFinite(total) || !Number.isFinite(value) || total <= 0) return null
  const now = Math.max(0, Math.min(total, value))
  return <View accessible accessibilityRole="progressbar" accessibilityLabel={label}
    aria-valuemin={0} aria-valuemax={total} aria-valuenow={now} style={s.track}>
    <View style={[s.fill, { width: `${100 * now / total}%` }]} />
  </View>
}

export function EmptyState({ icon, title, message, children }: {
  icon: IconName
  title: string
  message: string
  children?: ReactNode
}) {
  return <View style={s.empty}>
    <Icon name={icon} size="navigation" color={t.color.action} />
    <Text accessibilityRole="header" style={s.title}>{title}</Text>
    <Text style={s.detail}>{message}</Text>
    {children}
  </View>
}

export function AvatarGroup({ names, label }: { names: readonly string[]; label: string }) {
  if (!names.length) return null
  const visible = names.slice(0, 3)
  return <View accessible accessibilityLabel={label} style={s.avatars}>
    {visible.map((name, index) => <View key={index} style={s.avatar}>
      <Text style={s.initial}>{Array.from(name.trim())[0]?.toLocaleUpperCase('vi-VN') || '?'}</Text>
    </View>)}
    {names.length > visible.length && <Text style={s.more}>+{names.length - visible.length}</Text>}
  </View>
}

const s = StyleSheet.create({
  message: { gap: t.layout.itemGap, padding: t.spacing.md, borderRadius: t.radius.control },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.layout.inlineGap },
  messageText: { ...t.text.supporting, flex: 1 },
  tag: {
    ...t.text.label, alignSelf: 'flex-start', flexShrink: 1,
    paddingHorizontal: t.spacing.sm, paddingVertical: t.spacing.xs, borderRadius: t.radius.small,
  },
  track: { height: t.spacing.sm, backgroundColor: t.progress.track, borderRadius: t.radius.small, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: t.progress.fill, borderRadius: t.radius.small },
  empty: { gap: t.layout.inlineGap, alignItems: 'center', paddingVertical: t.layout.cardPadding },
  title: { ...t.text.cardTitle, color: t.color.text, textAlign: 'center' },
  detail: { ...t.text.supporting, color: t.color.supporting, textAlign: 'center' },
  avatars: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: t.spacing.xs },
  avatar: {
    minWidth: t.spacing.xxxl, minHeight: t.spacing.xxxl, padding: t.spacing.xs, alignItems: 'center',
    justifyContent: 'center', backgroundColor: t.color.actionTint, borderRadius: t.radius.round,
  },
  initial: { ...t.text.label, color: t.color.actionPressed },
  more: { ...t.text.label, color: t.color.supporting },
})
