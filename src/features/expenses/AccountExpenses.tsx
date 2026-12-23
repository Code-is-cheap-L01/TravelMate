import { useState } from 'react'
import { StyleSheet, Text } from 'react-native'
import { Button, Card, SectionTitle, TextField } from '../../shared/Primitives'
import { colors, spacing, typography } from '../../shared/theme'
import { TripSummary } from '../trips/TripSummary'
import type { AccountView } from '../trips/accountView'
import type { Expense } from '../../models'
import { formatVnd } from './utils/format'

export function AccountExpenses({ view, openTrips, addExpense, updateAmount, busy }: {
  view: AccountView; openTrips: () => void; addExpense: () => void; busy: boolean
  updateAmount: (expense: Expense, amount: number, done: () => void) => void
}) {
  const { trip, members, total, count, owner, pendingExpenses, expenses, localPayload, pendingFor } = view
  const [editing, setEditing] = useState<Expense>()
  const [amount, setAmount] = useState('')
  if (!trip) return null
  return <>
    <TripSummary label="TỔNG CHI" title={formatVnd(total)} detail={trip.name}
      footer={count + ' khoản chi'} metric={members.filter(m => m.status === 'active').length + ' thành viên'} />
    <Button label="Ghi chi phí" disabled={!owner} onPress={addExpense} />
    <SectionTitle title="Các khoản chi" action="Đổi chuyến" onAction={openTrips} />
    {!count && <Card><Text style={s.note}>Chưa có khoản chi nào cho chuyến này.</Text></Card>}
    {pendingExpenses.map(row => <Card key={row.mutation.entityId} style={s.stack}>
      <Text style={s.name}>{row.label}</Text>
      <Text style={s.total}>{formatVnd(Number(row.mutation.payload?.amountVnd))}</Text>
      <Text style={s.note}>Đã lưu trên máy · Chờ đồng bộ</Text>
    </Card>)}
    {expenses.map(e => <Card key={e.id} style={s.stack}>
      <Text style={s.name}>{e.title}</Text>
      <Text style={s.total}>{formatVnd(Number(localPayload(e.id)?.amountVnd ?? e.amountVnd))}</Text>
      <Text style={s.note}>{members.find(m => m.id === e.payerMemberId)?.displayName ?? 'Thành viên'} trả · chia {e.allocations.length} người</Text>
      {pendingFor(e.id) && <Text style={s.note}>Chưa đồng bộ</Text>}
      {owner?.id === e.createdByMemberId && !pendingFor(e.id) && (editing?.id === e.id ? <>
        <TextField label="Số tiền mới" keyboardType="numeric" value={amount} onChangeText={setAmount} />
        <Button label="Lưu số tiền" disabled={busy || !/^\d+$/.test(amount) || !Number.isSafeInteger(+amount) || +amount <= 0}
          onPress={() => updateAmount(editing, +amount, () => setEditing(undefined))} />
        <Button label="Hủy" variant="quiet" onPress={() => setEditing(undefined)} />
      </> : <Button label="Sửa số tiền" variant="quiet" onPress={() => { setEditing(e); setAmount(String(e.amountVnd)) }} />)}
    </Card>)}
  </>
}

const s = StyleSheet.create({
  stack: { gap: spacing.md },
  total: { ...typography.title, color: colors.primaryDark },
  name: { ...typography.subtitle, color: colors.ink },
  note: { ...typography.body, color: colors.muted },
})
