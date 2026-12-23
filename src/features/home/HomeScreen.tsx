import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import { colors, spacing, typography } from '../../shared/theme'
import { PageHeading } from '../../shared/Navigation'
import { Button, Card, Page, SectionTitle } from '../../shared/Primitives'
import { TripSummary, StopRow, dateRange } from '../trips/TripSummary'
import { formatVnd } from '../expenses/utils/format'
import { useDemoTrip } from './useDemoTrip'

type Props = { onOpenProfile: () => void; openTrips: () => void; openExpenses: () => void }

export function HomeScreen({ onOpenProfile, openTrips, openExpenses }: Props) {
  const { data, loading, error, reload } = useDemoTrip()
  return <Page>
    <PageHeading title="Chuyến đi của bạn" eyebrow="TRAVELMATE · BẢN MẪU" onProfile={onOpenProfile} />
    {loading && <View style={s.loading}>
      <ActivityIndicator color={colors.primary} />
      <Text style={s.note}>Đang tải chuyến đi mẫu…</Text>
    </View>}
    {!!error && <Card style={s.stack}>
      <Text style={s.name}>Chưa tải được chuyến đi mẫu</Text>
      <Text style={s.note}>Bạn vẫn có thể mở lịch trình và sổ chi phí Đà Lạt trên máy.</Text>
      <Button label="Thử kết nối lại" variant="secondary" onPress={() => void reload()} />
    </Card>}
    {data && <TripSummary label="CHUYẾN ĐI MẪU" title={data.trip.name}
      detail={dateRange(data.trip.startDate, data.trip.endDate)}
      footer={data.members.length + ' thành viên'} metric={data.stops.length + ' điểm dừng'} />}
    <View style={s.stack}>
      <SectionTitle title="Lịch trình" action={data ? 'Làm mới' : undefined} onAction={() => void reload()} />
      {data && !!data.stops.length && <Card style={s.stack}>
        {data.stops.slice(0, 3).map(stop => <StopRow key={stop.id} title={stop.name} status={stop.status}
          detail={'Ngày ' + stop.day + (stop.scheduledAt ? ' · ' + new Date(stop.scheduledAt).toLocaleTimeString('vi-VN', {
            hour: '2-digit', minute: '2-digit', timeZone: data.trip.timeZone,
          }) : '')} />)}
      </Card>}
      <Button label="Mở lịch trình mẫu Đà Lạt" onPress={openTrips} />
    </View>
    <View style={s.stack}>
      <SectionTitle title="Chi phí gần đây" />
      {data && <Card style={s.stack}>
        {!data.expenses.length && <Text style={s.note}>Chưa có khoản chi nào.</Text>}
        {[...data.expenses].sort((a,b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt)).slice(0, 3).map(expense =>
          <View key={expense.id} style={s.line}>
            <View style={{ flex: 1 }}>
              <Text style={s.name}>{expense.title}</Text>
              <Text style={s.note}>{data.members.find(m => m.id === expense.payerMemberId)?.displayName ?? 'Thành viên'} trả</Text>
            </View>
            <Text style={s.name}>{formatVnd(expense.amountVnd)}</Text>
          </View>)}
      </Card>}
      <Button label="Mở sổ mẫu trên máy" variant="secondary" onPress={openExpenses} />
      <Text style={s.note}>Các thay đổi trong sổ trên máy được lưu riêng với bản mẫu trên trang này.</Text>
    </View>
  </Page>
}

const s = StyleSheet.create({
  loading: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  stack: { gap: spacing.md },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  name: { ...typography.subtitle, color: colors.ink },
  note: { ...typography.body, color: colors.muted },
})
