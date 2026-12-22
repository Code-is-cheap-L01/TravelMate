import { useCallback, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useFocusEffect } from '@react-navigation/native'
import { Button, Card, Page } from '../../shared/Primitives'
import { colors, SPACING } from '../../shared/theme'
import { readItinerary } from './temporaryItinerary'

export function TripsScreen({ onLive, onExpenses }: { onLive: () => void; onExpenses: () => void }) {
  const [stops, setStops] = useState(readItinerary)
  useFocusEffect(useCallback(() => { setStops(readItinerary()) }, []))
  const finished = stops.every(stop => ['completed', 'skipped'].includes(stop.status))
  return (
    <Page>
      <Text style={s.title}>Chuyến đi</Text>
      <Card style={s.card}>
        <Text style={s.badge}>LỊCH TRÌNH MẪU · CHỈ XEM</Text>
        <Text style={s.title}>Đà Lạt</Text>
        <Text style={s.note}>Tiến độ lưu trên thiết bị này. Chưa hỗ trợ mời thành viên hoặc cùng sửa lịch trình.</Text>
        {stops.map(stop => (
          <View key={stop.id} style={s.row}>
            <Text style={s.time}>{stop.scheduledAt.slice(11, 16)}</Text>
            <View style={{ flex: 1 }}>
              <Text style={s.name}>{stop.name}</Text>
              <Text style={s.note}>{{ planned: 'Sắp tới', in_progress: 'Đang diễn ra', completed: 'Đã đến', skipped: 'Đã bỏ qua' }[stop.status]}</Text>
            </View>
          </View>
        ))}
        <Button label={finished ? 'Xem lại tổng kết' : 'Mở hành trình trực tiếp'} onPress={onLive} />
      </Card>
      <Card style={s.card}>
        <Text style={s.name}>Sổ chi phí mẫu</Text>
        <Text style={s.note}>Chi phí mới trong hành trình được lưu vào sổ Đà Lạt và chia theo thành viên bạn chọn.</Text>
        <Button label="Mở sổ chi phí" variant="secondary" onPress={onExpenses} />
      </Card>
    </Page>
  )
}

const s = StyleSheet.create({
  card: { padding: SPACING.lg, gap: SPACING.md, marginTop: SPACING.lg },
  title: { color: colors.ink, fontSize: 24, fontWeight: '800' },
  badge: { color: colors.primaryDark, fontSize: 12, fontWeight: '700' },
  note: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  name: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  time: { color: colors.primaryDark, fontWeight: '700' },
  row: { flexDirection: 'row', gap: SPACING.lg, borderTopWidth: 1, borderColor: colors.border, paddingTop: SPACING.md },
})
