import { StyleSheet, Text, View } from 'react-native'
import { Button, Card, SectionTitle } from '../../shared/Primitives'
import { colors, spacing, typography } from '../../shared/theme'
import { TripSummary, StopRow, dateRange } from '../trips/TripSummary'
import type { AccountView } from '../trips/accountView'
import { formatVnd } from '../expenses/utils/format'

export function AccountOverview({ view, openTrips, openExpenses, addExpense }: {
  view: AccountView; openTrips: () => void; openExpenses: () => void; addExpense: () => void
}) {
  const { trip, members, next, finished, stops, status, pendingStops, total, count, owner } = view
  if (!trip) return null
  return <>
    <TripSummary label="CHUYẾN ĐANG CHỌN" title={trip.name}
      detail={dateRange(trip.startDate, trip.endDate)}
      footer={members.filter(m => m.status === 'active').length + ' thành viên'}
      metric={finished + '/' + stops.length + ' chặng đã qua'} />
    <View style={s.stack}>
      <SectionTitle title="Điểm tiếp theo" />
      <Card style={s.stack}>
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
        <Button label="Ghi chi phí" disabled={!owner} onPress={addExpense} />
      </Card>
    </View>
  </>
}

const s = StyleSheet.create({
  stack: { gap: spacing.md },
  total: { ...typography.title, color: colors.primaryDark },
  note: { ...typography.body, color: colors.muted },
})
