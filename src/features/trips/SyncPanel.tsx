import Ionicons from '@expo/vector-icons/Ionicons'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useStore } from 'zustand'
import { useAccount } from '../../store/AccountProvider'
import { Button, Card } from '../../shared/Primitives'
import { colors, spacing, radius, typography } from '../../shared/theme'
import type { Stop } from '../../models'
import type { Pending } from '../../storage/account'
import { formatVnd } from '../expenses/utils/format'
import { statusLabel } from './TripSummary'

export function SyncPanel() {
  const { engine, online, realtime } = useAccount()!
  const { data, syncing, error } = useStore(engine.store)
  const snapshot = data?.snapshot
  const outbox = data?.outbox ?? []
  const [expanded, setExpanded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const attention = !!(problem || error || outbox.some(row => row.state !== 'pending'))
  const visible = expanded || attention || !data
  async function resolve(row: Pending, choice: 'discard' | 'retry' | 'overwrite') {
    setBusy(true)
    setProblem('')
    try {
      await engine.resolve(row.mutation.clientMutationId, choice)
      if (online && choice !== 'discard') void engine.sync(true)
    } catch (err) {
      setProblem(err instanceof Error ? err.message : 'Không lưu được thay đổi.')
    } finally { setBusy(false) }
  }
  return <View>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: visible }}
      disabled={attention || !data} onPress={() => setExpanded(!expanded)}
      style={[s.bar, (!online || outbox.length > 0) && s.waiting, attention && s.alert]}>
      <Ionicons name={attention ? 'alert-circle-outline' : !online ? 'cloud-offline-outline' : 'cloud-outline'}
        color={colors.ink} size={18} />
      <Text style={s.caption}>{error ? 'Đồng bộ thất bại' : !online ? 'Ngoại tuyến' : syncing ? 'Đang đồng bộ…' : 'Đã kết nối'} · {outbox.length} thay đổi chưa đồng bộ</Text>
      {!attention && data && <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={colors.ink} />}
    </Pressable>
    {visible && <Card style={s.card}>
        {online && data?.selectedId && <Text style={s.note}>
          {realtime ? 'Đang nhận cập nhật trực tiếp' : 'Đang kết nối lại · Tạm cập nhật định kỳ'}
        </Text>}
        {!!data?.syncedAt && <Text style={s.note}>Cập nhật lúc {new Date(data.syncedAt).toLocaleString('vi-VN')}</Text>}
        {!!(error || problem) && <Text accessibilityRole="alert" style={s.error}>{problem || error}</Text>}
        {data ? <Button label="Đồng bộ ngay" variant="secondary" loading={syncing} disabled={!online}
          onPress={() => void engine.sync(true)} /> : error ? <Button label="Thử lại" onPress={() => void engine.load()} /> : <Text style={s.body}>Đang mở dữ liệu…</Text>}
        {outbox.map(row => {
          const { mutation: m } = row
          const server = m.entityType === 'expense' ? snapshot?.expenses.find(e => e.id === m.entityId)
            : m.entityType === 'trip' ? snapshot?.trips.find(t => t.id === m.entityId) : snapshot?.stops.find(stop => stop.id === m.entityId)
          return <View key={m.clientMutationId} style={s.row}>
            <Text style={s.bold}>{row.label} · {row.state === 'pending' ? 'Đã lưu trên máy' : row.state === 'conflict' ? 'Xung đột' : 'Bị từ chối'}</Text>
            {m.payload?.amountVnd != null && <Text style={s.body}>Tại máy: {formatVnd(Number(m.payload.amountVnd))}</Text>}
            {m.payload?.status != null && <Text style={s.body}>Tại máy: {statusLabel[m.payload.status as Stop['status']]}</Text>}
            {row.state !== 'pending' && <>
              <Text style={s.error}>{row.error}</Text>
              {m.entityType === 'expense' && <Text style={s.note}>Tổng chi chưa tính thay đổi này.</Text>}
              {server && <Text style={s.body}>Trên máy chủ: {'amountVnd' in server ? formatVnd(server.amountVnd) : 'status' in server ? server.name + ' · ' + statusLabel[server.status] : server.name + ' · ' + server.startDate + ' – ' + server.endDate}</Text>}
              <Button label="Bỏ thay đổi trên máy" disabled={busy} variant="secondary" onPress={() => resolve(row, 'discard')} />
              {row.state === 'conflict' && m.operation === 'update' && server && row.serverVersion === server.version
                ? <Button label="Ghi đè bằng bản trên máy" variant="danger" disabled={busy} onPress={() => resolve(row, 'overwrite')} />
                : <Button label="Thử gửi lại" disabled={busy} onPress={() => resolve(row, 'retry')} />}
            </>}
          </View>
        })}
    </Card>}
  </View>
}

const s = StyleSheet.create({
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
