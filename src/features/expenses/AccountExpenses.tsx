import { useState } from 'react'
import { StyleSheet, Text } from 'react-native'
import { Button, Card, SectionTitle, TextField } from '../../shared/Primitives'
import { colors, spacing, typography } from '../../shared/theme'
import { SegmentTabs } from '../../shared/Navigation'
import { SettlementPanel } from './SettlementPanel'
import { TripSummary } from '../trips/TripSummary'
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
    <TripSummary label="TỔNG CHI" title={formatVnd(total)} detail={trip.name}
      footer={count + ' khoản chi'} metric={members.filter(m => m.status === 'active').length + ' thành viên'} />
    <Button label="Ghi chi phí" disabled={!owner} onPress={addExpense} />
    <SegmentTabs labels={['Sổ chi', 'Quyết toán']} selected={section} onSelect={setSection} />
    {section === 1 ? <SettlementPanel view={view} /> : <>
    <SectionTitle title="Các khoản chi" action="Đổi chuyến" onAction={openTrips} />
    {!count && <Card><Text style={s.note}>Chưa có khoản chi nào cho chuyến này.</Text></Card>}
    {ledger.map(e => <Card key={e.id} style={s.stack}>
      <Text style={s.name}>{e.title}</Text>
      <Text style={s.total}>{formatVnd(e.amountVnd)}</Text>
      <Text style={s.note}>{members.find(m => m.id === e.payerMemberId)?.displayName ?? 'Thành viên'} trả · chia {e.allocations.length} người</Text>
      <Text style={s.note}>{e.stopId ? view.stops.find(stop => stop.id === e.stopId)?.name ?? 'Điểm đã xóa' : 'Chi phí chung'} · {new Date(e.occurredAt).toLocaleDateString('vi-VN')}</Text>
      {pendingFor(e.id) && <Text style={s.note}>{e.expense ? 'Chưa đồng bộ' : 'Đã lưu trên máy · Chờ đồng bộ'}</Text>}
      {e.expense && owner?.id === e.expense.createdByMemberId && !pendingFor(e.id) && (deleting?.id === e.id ? <>
        <Text style={s.note}>Xóa khoản chi này khỏi sổ và công nợ?</Text>
        <Button label="Xác nhận xóa" variant="danger" disabled={busy} onPress={() => removeExpense(deleting, () => setDeleting(undefined))} />
        <Button label="Hủy" variant="quiet" onPress={() => setDeleting(undefined)} />
      </> : editing?.id === e.id ? <>
        <TextField label="Số tiền mới" keyboardType="numeric" value={amount} onChangeText={setAmount}
          error={validAmount ? undefined : 'Nhập số tiền VND nguyên lớn hơn 0.'} />
        <Button label="Lưu số tiền" disabled={busy || !validAmount}
          onPress={() => updateAmount(editing, +amount, () => setEditing(undefined))} />
        <Button label="Hủy" variant="quiet" onPress={() => setEditing(undefined)} />
      </> : <>
        <Button label="Sửa số tiền" variant="quiet" onPress={() => { setEditing(e.expense!); setAmount(String(e.amountVnd)) }} />
        <Button label="Xóa khoản chi" variant="danger" onPress={() => setDeleting(e.expense!)} />
      </>)}
    </Card>)}
    </>}
  </>
}

const s = StyleSheet.create({
  stack: { gap: spacing.md },
  total: { ...typography.title, color: colors.primaryDark },
  name: { ...typography.subtitle, color: colors.ink },
  note: { ...typography.body, color: colors.muted },
})
