import Ionicons from '@expo/vector-icons/Ionicons'
import { useState, type ReactElement } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import { useStore } from 'zustand'
import { useAccount } from '../../store/AccountProvider'
import { Button, Card, StatusMessage } from '../../shared/pilot'
import { colors, spacing, radius, typography } from '../../shared/theme'
import type { Stop } from '../../models'
import type { Pending } from '../../storage/account'
import { formatVnd } from '../expenses/utils/format'
import { statusLabel } from './TripSummary'
import { pilotTheme as t } from '../../shared/pilotTheme'

export function SyncPanel({ heading }: { heading?: ReactElement }) {
  const { engine, online, realtime } = useAccount()!
  const { data, syncing, error } = useStore(engine.store)
  const snapshot = data?.snapshot
  const outbox = data?.outbox ?? []
  const [expanded, setExpanded] = useState(false)
  const [busy, setBusy] = useState<string>()
  const [problem, setProblem] = useState('')
  const failure = problem || error
  const requiresAction = !!problem || outbox.some(row => row.state !== 'pending')
  const attention = !!error || requiresAction
  const showAlert = requiresAction || (online && attention)
  const visible = expanded || attention || !data
  async function resolve(row: Pending, choice: 'discard' | 'retry' | 'overwrite') {
    setBusy(row.mutation.clientMutationId)
    setProblem('')
    try {
      await engine.resolve(row.mutation.clientMutationId, choice)
      if (online && choice !== 'discard') void engine.sync(true)
    } catch (err) {
      setProblem(err instanceof Error ? err.message : 'Không lưu được thay đổi.')
    } finally { setBusy(undefined) }
  }
  const compact = !!heading && online && !attention && !outbox.length && !!data
  const state = !data ? (error ? 'Không mở được dữ liệu' : 'Đang mở dữ liệu…')
    : !online ? 'Ngoại tuyến' : error ? 'Đồng bộ thất bại'
    : attention ? 'Cần xử lý' : syncing ? 'Đang đồng bộ…' : 'Đã kết nối'
  const summary = data ? state + ' · ' + outbox.length + ' thay đổi chưa đồng bộ' : state
  const canToggle = !!data && !attention
  const toggle = data && <Pressable accessibilityRole={canToggle ? 'button' : 'text'}
      accessibilityLabel={summary} aria-expanded={canToggle ? visible : undefined}
      accessibilityHint={canToggle ? (visible ? 'Thu gọn chi tiết đồng bộ' : 'Xem chi tiết đồng bộ') : undefined}
      disabled={!canToggle} onPress={() => setExpanded(!expanded)}
      style={({ pressed }) => [s.bar, (!online || outbox.length > 0) && s.waiting, showAlert && s.alert,
        compact && s.compact, canToggle && (pressed || (compact && visible)) && s.active]}>
      {syncing && online && !attention ? <ActivityIndicator size="small" color={t.color.accentDark} /> :
        <Ionicons accessible={false} aria-hidden name={showAlert ? 'alert-circle-outline' : !online ? 'cloud-offline-outline' :
          outbox.length ? 'cloud-upload-outline' : 'cloud-outline'}
          color={compact ? t.color.accentDark : colors.ink} size={compact ? t.icon.size.action : 18} />}
      {!compact && <Text accessibilityLiveRegion="polite" style={s.caption}>{summary}</Text>}
      {!compact && canToggle && <Ionicons accessible={false} aria-hidden name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={colors.ink} />}
    </Pressable>
  return <View style={s.stack}>
    {!!heading && <View style={s.heading}><View style={s.grow}>{heading}</View>{compact && toggle}</View>}
    {!compact && toggle}
    {visible && <Card style={s.card}>
        {compact && <Text style={s.bold}>{summary}</Text>}
        {!online && !!snapshot && <Text style={s.note}>Bạn đang xem dữ liệu đã lưu trên máy.</Text>}
        {!online && outbox.some(row => row.state === 'pending') && <Text style={s.note}>
          Ứng dụng sẽ thử gửi các thay đổi đang chờ khi có mạng.
        </Text>}
        {online && !failure && data?.selectedId && <Text style={s.note}>
          {realtime ? 'Đang nhận cập nhật trực tiếp' : 'Đang kết nối lại · Tạm cập nhật định kỳ'}
        </Text>}
        {!!data?.syncedAt && <Text style={s.note}>Cập nhật lúc {new Date(data.syncedAt).toLocaleString('vi-VN')}</Text>}
        {!!failure && <StatusMessage tone={data && !online && !problem ? 'warning' : 'error'} message={failure} />}
        {data && online && <Button label="Đồng bộ ngay" variant="secondary" loading={syncing}
          onPress={() => void engine.sync(true)} />}
        {!data && (error ? <Button label="Thử lại" onPress={() => void engine.load()} />
          : <StatusMessage busy message={state} />)}
        {outbox.map(row => {
          const { mutation: m } = row
          const server = m.entityType === 'expense' ? snapshot?.expenses.find(e => e.id === m.entityId)
            : m.entityType === 'trip' ? snapshot?.trips.find(t => t.id === m.entityId) : snapshot?.stops.find(stop => stop.id === m.entityId)
          return <View key={m.clientMutationId} style={s.row}>
            <Text style={s.bold}>{row.label} · {row.state === 'pending' ? 'Đã lưu trên máy' : row.state === 'conflict' ? 'Xung đột' : 'Bị từ chối'}</Text>
            {busy === m.clientMutationId && <StatusMessage busy message="Đang xử lý thay đổi…" />}
            {m.payload?.amountVnd != null && <Text style={s.body}>Tại máy: {formatVnd(Number(m.payload.amountVnd))}</Text>}
            {m.payload?.status != null && <Text style={s.body}>Tại máy: {statusLabel[m.payload.status as Stop['status']]}</Text>}
            {row.state !== 'pending' && <>
              <Text style={s.error}>{row.error}</Text>
              {m.entityType === 'expense' && <Text style={s.note}>Tổng chi chưa tính thay đổi này.</Text>}
              {server && <Text style={s.body}>Trên máy chủ: {'amountVnd' in server ? formatVnd(server.amountVnd) : 'status' in server ? server.name + ' · ' + statusLabel[server.status] : server.name + ' · ' + server.startDate + ' – ' + server.endDate}</Text>}
              <Button label="Bỏ thay đổi trên máy" disabled={!!busy} variant="secondary" onPress={() => resolve(row, 'discard')} />
              {row.state === 'conflict' && m.operation === 'update' && server && row.serverVersion === server.version
                ? <Button label="Ghi đè bằng bản trên máy" variant="danger" disabled={!!busy} onPress={() => resolve(row, 'overwrite')} />
                : <Button label="Thử gửi lại" disabled={!!busy} onPress={() => resolve(row, 'retry')} />}
            </>}
          </View>
        })}
    </Card>}
  </View>
}

const s = StyleSheet.create({
  stack: { gap: t.spacing.sm },
  heading: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs },
  grow: { flex: 1 },
  compact: { width: t.layout.minTouchSize, justifyContent: 'center', backgroundColor: t.color.accentTint },
  active: { backgroundColor: t.color.navigationTint },
  bar: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.md, minHeight: 44,
    padding: spacing.sm, gap: spacing.sm, backgroundColor: colors.secondarySoft },
  waiting: { backgroundColor: colors.warningSoft },
  alert: { backgroundColor: colors.dangerSoft },
  caption: { flex: 1, color: colors.ink, ...typography.caption },
  bold: { ...typography.subtitle, color: colors.ink },
  row: { gap: spacing.sm, borderTopWidth: 1, borderColor: colors.border, paddingTop: spacing.md },
  card: { gap: spacing.md, padding: spacing.lg },
  body: { color: colors.ink, ...typography.body },
  note: { color: colors.muted, ...typography.body },
  error: { color: colors.danger, ...typography.body },
})
