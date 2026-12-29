import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { api } from '../../api'
import type { Settlement } from '../../api/expenses'
import { Button, Card, SectionTitle, StatusMessage, StatusTag } from '../../shared/pilot'
import { colors, spacing, typography } from '../../shared/theme'
import { useAccount } from '../../store/AccountProvider'
import type { AccountView } from '../trips/accountView'
import { buildSettlementSummary } from './utils/debtSettlement'
import { formatVnd } from './utils/format'
import { VietQRModal } from './vietqr/VietQRModal'

export function SettlementPanel({ view }: { view: AccountView }) {
  const { online, engine, userId } = useAccount()!
  const { trip, members, ledger, unsettled, snapshot, owner } = view
  const revision = JSON.stringify([trip?.version, members.map(m => [m.id, m.version]), ledger.map(e => [e.id, e.expense?.version])])
  const [checked, setChecked] = useState<{ revision: string; result: Settlement }>()
  const [error, setError] = useState('')
  const [selected, select] = useState<{ id: string; revision: string }>()
  const id = trip?.id
  useEffect(() => {
    let active = true
    if (!online || unsettled) { select(undefined); setChecked(undefined) }
    else select(previous => previous?.revision === revision ? previous : undefined)
    setError('')
    if (!online || !id || unsettled) return
    void api.expenses.settlement(id).then(result => {
      if (active && result.tripId === id) setChecked({ result, revision })
    }).catch(() => { if (active) { setChecked(undefined); setError('Chưa đối chiếu được công nợ với máy chủ.') } })
    return () => { active = false }
  }, [online, id, unsettled, snapshot, revision])
  if (!trip) return null
  const memberName = (key: string) => members.find(m => m.id === key)?.displayName ?? 'Thành viên'
  let local
  try {
    local = buildSettlementSummary(members.map(m => ({ id: m.id, name: m.displayName, isActive: m.status === 'active' })),
      ledger.map(e => ({ ...e, splits: e.allocations })), trip.name)
  } catch {
    return <Card><Text style={s.note}>Dữ liệu chia tiền chưa đầy đủ. Hãy đồng bộ lại.</Text>
      <Button label="Tải lại" onPress={() => void engine.refreshSnapshot()} disabled={!online} /></Card>
  }
  const result = online && !unsettled && checked?.revision === revision ? checked?.result : undefined
  const confirmed = result && result.balances.length === local.balances.length &&
    result.balances.every(b => local.balances.some(item => item.memberId === b.memberId && item.netBalanceVnd === b.netBalanceVnd))
  const transfers = confirmed ? result.transfers : local.transfers
  const selectedTransfer = confirmed && selected?.revision === revision && result.transfers.find(t => t.id === selected.id)
  return <>
    {!confirmed && <StatusMessage tone={!online || unsettled ? 'warning' : error || result ? 'error' : 'info'}
      busy={online && !unsettled && !error && !result}
      message={!online ? 'Ngoại tuyến · Công nợ tạm tính trên máy.' : unsettled
        ? 'Còn thay đổi chưa đồng bộ. Số dư dưới đây là tạm tính.' : error ||
          (result ? 'Công nợ đã thay đổi. Hãy tải lại.' : 'Đang đối chiếu với máy chủ…')}>
      {online && <Button label="Đồng bộ lại" variant="secondary" onPress={() => void engine.refreshSnapshot()} />}
    </StatusMessage>}
    <View style={s.stack}>
      <SectionTitle title="Gợi ý chuyển tiền" />
      {!transfers.length && <Text style={s.note}>Không có khoản cần chuyển.</Text>}
      {transfers.map(t => <Card key={t.id} style={s.stack}>
        <Text style={s.amount}>{formatVnd(t.amountVnd)}</Text>
        <Text style={s.note}>Người trả · <Text style={s.label}>{memberName(t.fromMemberId)}</Text></Text>
        <Text style={s.note}>Người nhận · <Text style={s.label}>{memberName(t.toMemberId)}</Text></Text>
        {confirmed && <Button icon="bank" label="Tạo VietQR" onPress={() => select({ id: t.id, revision })} />}
      </Card>)}
    </View>
    <View style={s.stack}>
      <SectionTitle title="Số dư từng người" />
      {local.balances.map(b => <Card key={b.memberId} style={s.stack}>
        <Text style={s.label}>{b.name}{b.memberId === owner?.id ? ' (bạn)' : ''}{!b.isActive ? ' · Đã rời nhóm' : ''}</Text>
        <StatusTag tone={b.netBalanceVnd < 0 ? 'error' : b.netBalanceVnd > 0 ? 'success' : 'info'}
          label={b.netBalanceVnd === 0 ? 'Đã cân bằng' : (b.netBalanceVnd > 0 ? 'Được nhận ' : 'Cần trả ') + formatVnd(Math.abs(b.netBalanceVnd))} />
        <Text style={s.note}>Đã trả {formatVnd(b.totalPaidVnd)} · Phần chia {formatVnd(b.totalOwedVnd)}</Text>
      </Card>)}
    </View>
    {selectedTransfer && <VietQRModal transfer={selectedTransfer} from={memberName(selectedTransfer.fromMemberId)}
      to={memberName(selectedTransfer.toMemberId)} recipientUserId={selectedTransfer.toMemberId === owner?.id ? userId : undefined}
      close={() => select(undefined)} />}
  </>
}

const s = StyleSheet.create({
  label: { ...typography.subtitle, color: colors.ink },
  note: { ...typography.body, color: colors.muted },
  amount: { ...typography.section, color: colors.primaryDark },
  stack: { gap: spacing.sm },
})
