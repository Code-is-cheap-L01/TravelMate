import { StyleSheet, Text, View } from 'react-native'
import { Button, Card, SectionTitle } from '../../shared/Primitives'
import { colors, spacing, typography } from '../../shared/theme'
import { getTripPhase, getTripPhaseLabel } from '../trips/itineraryValidation'
import { TripSummary, StopRow, dateRange } from '../trips/TripSummary'
import type { AccountView } from '../trips/accountView'
import { formatVnd } from '../expenses/utils/format'

export function AccountOverview({ view, openTrips, openExpenses, addExpense }: {
  view: AccountView; openTrips: () => void; openExpenses: () => void; addExpense: () => void
}) {
  const { trip, members, next, finished, stops, status, pendingStops, total, count, owner } = view
  if (!trip) return null
  return <>
    <TripSummary label={getTripPhaseLabel(getTripPhase(trip.startDate, trip.endDate)).toLocaleUpperCase("vi-VN")} title={trip.name}
      detail={dateRange(trip.startDate, trip.endDate)}
      footer={members.filter(m => m.status === 'active').length + ' thành viên'}
      metric={finished + '/' + stops.length + ' chặng đã qua'} />
    <View style={s.stack}>
      <SectionTitle title="Điểm tiếp theo" />
      <Card style={s.stack}>
        {!!stops.length && <View accessibilityRole="progressbar" accessibilityLabel="Tiến độ hành trình"
          accessibilityValue={{ min: 0, max: stops.length, now: finished }} style={s.track}>
          <View style={[s.fill, { width: `${100 * finished / stops.length}%` }]} />
        </View>}
        {next ? <StopRow title={next.name} detail={'Ngày ' + next.day} status={status(next)} />
          : <Text style={s.note}>{pendingStops.length ? 'Đang chờ đồng bộ điểm mới.' : stops.length ? 'Đã đi hết lịch trình.' : 'Chưa có điểm dừng.'}</Text>}
        <Button label={stops.length ? 'Quản lý chuyến đi' : 'Thêm điểm dừng'} variant="secondary" onPress={openTrips} />
      </Card>
    </View>
    <View style={s.stack}>
      <SectionTitle title="Chi phí nhóm" action="Xem sổ chi phí" onAction={openExpenses} />
      <Card style={s.stack}>
        <Text style={s.total}>{formatVnd(total)}</Text>
        <Text style={s.note}>{count} khoản chi</Text>
        {view.ledger.slice(0, 3).map(e => <View key={e.id} style={s.line}>
          <Text style={s.label}>{e.title}</Text>
          <Text style={s.money}>{formatVnd(e.amountVnd)}</Text>
        </View>)}
        <Button label="Ghi chi phí" disabled={!owner} onPress={addExpense} />
      </Card>
    </View>
  </>
}

const s = StyleSheet.create({
  track: { height: 6, borderRadius: 3, backgroundColor: colors.primarySoft },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.secondary },
  line: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center', flexWrap: 'wrap' },
  label: { ...typography.body, color: colors.ink, flexGrow: 1, flexShrink: 1 },
  money: { ...typography.label, color: colors.ink },
  stack: { gap: spacing.md },
  total: { ...typography.title, color: colors.primaryDark },
  note: { ...typography.body, color: colors.muted },
})
