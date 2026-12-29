import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Button, Card, Divider, EmptyState, Icon, SectionTitle, SegmentTabs, StatusMessage, TextField } from '../../shared/pilot'
import { colors, spacing, typography } from '../../shared/theme'
import { pilotTheme as t } from '../../shared/pilotTheme'
import { SettlementPanel } from './SettlementPanel'
import type { AccountView } from '../trips/accountView'
import type { Expense } from '../../models'
import { formatVnd } from './utils/format'

export function AccountExpenses({ view, openTrips, addExpense, updateAmount, removeExpense, busy }: {
  view: AccountView; openTrips: () => void; addExpense: () => void; busy: boolean
  removeExpense: (expense: Expense, done: () => void) => void
  updateAmount: (expense: Expense, amount: number, done: () => void) => void
}) {
  const { trip, members, total, count, owner, ledger, pendingFor } = view
  const [section, setSection] = useState(0)
  const [deleting, setDeleting] = useState<Expense>()
  const [editing, setEditing] = useState<Expense>()
  const [amount, setAmount] = useState('')
  if (!trip) return null
  const validAmount = /^\d+$/.test(amount) && Number.isSafeInteger(+amount) && +amount > 0
  return <>
    <Card style={s.stack}>
      <View style={s.line}>
        <Icon name="expenses" color={t.color.action} />
        <Text style={s.name}>Tổng chi của nhóm</Text>
      </View>
      <Text style={s.total}>{formatVnd(total)}</Text>
      <Text style={s.note}>{count} khoản chi · {members.filter(m => m.status === 'active').length} thành viên</Text>
      <Button label="Ghi chi phí" icon="add" disabled={!owner} onPress={addExpense} />
    </Card>
    <SegmentTabs labels={['Sổ chi', 'Quyết toán']} selected={section} onSelect={setSection} />
    {section === 1 ? <SettlementPanel view={view} /> : <View style={s.stack}>
      <SectionTitle title="Các khoản chi" action="Đổi chuyến" onAction={openTrips} />
      {!count && <Card>
        <EmptyState icon="receipt" title="Chưa có khoản chi nào cho chuyến này."
          message="Chọn “Ghi chi phí” để nhập số tiền, người trả và những người cùng chia." />
      </Card>}
      {ledger.map(e => <Card key={e.id} style={s.stack}>
        <View style={[s.line, s.between]}>
          <Text style={s.name}>{e.title}</Text>
          <Text style={s.amount}>{formatVnd(e.amountVnd)}</Text>
        </View>
        <Text style={s.note}>{members.find(m => m.id === e.payerMemberId)?.displayName ?? 'Thành viên'} trả · chia {e.allocations.length} người</Text>
        <Text style={s.note}>{e.stopId ? view.stops.find(stop => stop.id === e.stopId)?.name ?? 'Điểm đã xóa' : 'Chi phí chung'} · {new Date(e.occurredAt).toLocaleDateString('vi-VN')}</Text>
        {pendingFor(e.id) && <StatusMessage tone="warning" icon="pending"
          message={e.expense ? 'Chưa đồng bộ' : 'Đã lưu trên máy · Chờ đồng bộ'} />}
        {e.expense && owner?.id === e.expense.createdByMemberId && !pendingFor(e.id) && (deleting?.id === e.id ? <>
          <Text style={s.note}>Xóa khoản chi này khỏi sổ và công nợ?</Text>
          <Button label="Xác nhận xóa" variant="danger" loading={busy} onPress={() => removeExpense(deleting, () => setDeleting(undefined))} />
          <Button label="Hủy" variant="quiet" onPress={() => setDeleting(undefined)} />
        </> : editing?.id === e.id ? <>
          <TextField label="Số tiền mới" keyboardType="numeric" value={amount} onChangeText={setAmount}
            error={validAmount ? undefined : 'Nhập số tiền VND nguyên lớn hơn 0.'} />
          <Button label="Lưu số tiền" loading={busy} disabled={!validAmount}
            onPress={() => updateAmount(editing, +amount, () => setEditing(undefined))} />
          <Button label="Hủy" variant="quiet" onPress={() => setEditing(undefined)} />
        </> : <>
          <Divider />
          <View style={s.line}>
            <Button style={s.control} label="Sửa số tiền" variant="quiet" onPress={() => { setEditing(e.expense!); setAmount(String(e.amountVnd)) }} />
            <Button style={s.control} label="Xóa khoản chi" variant="danger" onPress={() => setDeleting(e.expense!)} />
          </View>
        </>)}
      </Card>)}
    </View>}
  </>
}

const s = StyleSheet.create({
  stack: { gap: spacing.md },
  line: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center', flexWrap: 'wrap' },
  between: { justifyContent: 'space-between' },
  amount: { ...t.text.amount, color: colors.primaryDark, flexShrink: 1 },
  control: { flexGrow: 1, paddingHorizontal: spacing.sm, minHeight: t.layout.minTouchSize, maxWidth: '100%' },
  total: { ...t.text.display, color: colors.ink, fontVariant: ['tabular-nums'] },
  name: { ...typography.subtitle, flexShrink: 1, color: colors.ink },
  note: { ...typography.body, color: colors.muted },
})
