import { Text, View } from 'react-native'
import { Button, Card, Page, SectionTitle } from '../../shared/Primitives'
import { PageHeading } from '../../shared/Navigation'
import { colors, spacing, typography } from '../../shared/theme'
import { useTripStore } from '../../store/tripStore'
import { TripSummary, StopRow } from './TripSummary'

export function TripsScreen({ onLive, onExpenses }: { onLive: () => void; onExpenses: () => void }) {
  const stops = useTripStore(state => state.stops)
  const done = stops.filter(stop => ['completed', 'skipped'].includes(stop.status)).length
  const next = stops.find(stop => ['planned', 'in_progress'].includes(stop.status))
  return <Page>
    <PageHeading title="Chuyến đi" eyebrow="LỊCH TRÌNH MẪU" />
    <TripSummary label="TRÊN THIẾT BỊ NÀY" title="Đà Lạt"
      detail={next ? 'Tiếp theo · ' + next.name : 'Đã đi hết lịch trình'}
      footer="Tiến độ" metric={done + '/' + stops.length + ' chặng đã qua'} />
    <Button label={next ? 'Mở hành trình trực tiếp' : 'Xem lại tổng kết'} onPress={onLive} />
    <View style={{ gap: spacing.md }}>
      <SectionTitle title="Các điểm dừng" />
      <Card style={{ gap: spacing.lg }}>
        {stops.map(stop => <StopRow key={stop.id} title={stop.name} status={stop.status}
          detail={stop.scheduledAt.slice(11, 16)} />)}
      </Card>
    </View>
    <Button label="Mở sổ chi phí" variant="secondary" onPress={onExpenses} />
    <Text style={{ ...typography.caption, color: colors.muted }}>Chi phí ghi trên hành trình được lưu vào sổ mẫu Đà Lạt trên máy.</Text>
  </Page>
}
