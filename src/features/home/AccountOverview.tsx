import Ionicons from '@expo/vector-icons/Ionicons'
import { ImageBackground, Pressable, StyleSheet, Text, View } from 'react-native'
import { AvatarGroup, Button, Card, Divider, Icon, ProgressBar, SectionTitle, StatusTag } from '../../shared/pilot'
import { pilotTheme as t } from '../../shared/pilotTheme'
import { extractTimeHHmm, getTripPhase, getTripPhaseLabel } from '../trips/itineraryValidation'
import { dateRange } from '../trips/TripSummary'
import type { AccountView } from '../trips/accountView'
import { formatVnd } from '../expenses/utils/format'

const cover = require('../../../assets/travel-coast.jpg')

export function AccountOverview({ view, openTrips, openExpenses, addExpense }: {
  view: AccountView; openTrips: () => void; openExpenses: () => void; addExpense: () => void
}) {
  const { trip, members, next, finished, stops, status, pendingStops, total, count, owner } = view
  if (!trip) return <Card style={s.summary}>
    <ImageBackground source={cover} accessible={false} style={s.cover} imageStyle={s.photo} />
    <View style={s.body}>
      <Text accessibilityRole="header" style={s.title}>Bắt đầu chuyến đi đầu tiên</Text>
      <Text style={s.note}>Tạo chuyến đi hoặc nhập mã mời để cùng nhóm lên lịch trình và chia sẻ chi phí.</Text>
      <Button label="Quản lý chuyến đi" icon="trips" onPress={openTrips} />
    </View>
  </Card>

  const phase = getTripPhase(trip.startDate, trip.endDate)
  const names = members.filter(m => m.status === 'active').map(m => m.displayName)
  const time = next && extractTimeHHmm(next.scheduledAt, trip.timeZone)
  return <>
    <Card style={s.summary}>
      <Pressable accessibilityRole="button" accessibilityLabel={'Quản lý chuyến đi ' + trip.name + ', ' + getTripPhaseLabel(phase)}
        onPress={openTrips} style={({ pressed }) => pressed && s.coverPressed}>
        <ImageBackground source={cover} accessible={false} style={s.cover} imageStyle={s.photo}>
          <View style={s.phase}>
            <StatusTag label={getTripPhaseLabel(phase)} tone={phase === 'ongoing' ? 'success' : 'info'} />
          </View>
        </ImageBackground>
      </Pressable>
      <View style={s.body}>
        <View style={s.between}>
          <Text accessibilityRole="header" style={[s.title, trip.name.length > 32 && t.text.sectionTitle]}>{trip.name}</Text>
          {names.length > 1 && <AvatarGroup names={names} label={names.join(', ')} />}
        </View>
        <View style={s.line}>
          <Icon name="date" size="inline" color={t.color.supporting} />
          <Text style={s.note}>{dateRange(trip.startDate, trip.endDate)}</Text>
        </View>
        <View style={s.between}>
          <Text style={s.note}>{names.length} thành viên</Text>
          {!!stops.length && <Text style={s.note}>{finished}/{stops.length} chặng đã qua</Text>}
        </View>
        {!!stops.length && <View style={s.progress}>
          <ProgressBar label="Tiến độ hành trình" value={finished} total={stops.length} />
        </View>}
        {!stops.length && <Divider />}
        <Pressable accessibilityRole="button" accessibilityHint="Mở mục Chuyến đi"
          accessibilityLabel={next ? 'Xem lịch trình, ' + next.name + ', ngày ' + next.day + (time ? ', ' + time : '') : undefined}
          onPress={openTrips} style={({ pressed }) => [s.next, pressed && s.pressed]}>
          <View style={s.marker}><Icon name="stop" color={t.color.action} /></View>
          <View style={s.details}>
            {next ? <>
              <Text style={s.kicker}>{status(next) === 'in_progress' ? 'Đang đi' : 'Điểm tiếp theo'} · Ngày {next.day}</Text>
              <Text style={s.place}>{next.name}</Text>
            </> : <>
              <Text style={s.note}>{pendingStops.length ? 'Đang chờ đồng bộ điểm mới.' : stops.length ? 'Đã đi hết lịch trình.' : 'Chưa có điểm dừng.'}</Text>
              <Text style={s.link}>Quản lý chuyến đi</Text>
            </>}
          </View>
          {!!time && <Text style={s.link}>{time}</Text>}
          <Ionicons name="chevron-forward" size={20} color={t.color.navigation} />
        </Pressable>
      </View>
    </Card>
    <View style={s.costs}>
      <SectionTitle title="Chi phí nhóm" action="Xem sổ chi phí" onAction={openExpenses} />
      <Card>
        <View style={s.between}>
          <View style={s.amount}>
            <Text style={s.total}>{formatVnd(total)}</Text>
            <Text style={s.note}>{count} khoản chi</Text>
          </View>
          <Button label="Ghi chi phí" icon="add" disabled={!owner} onPress={addExpense} />
        </View>
        {!!count && <Divider />}
        {view.ledger.slice(0, 3).map(e => <View key={e.id} style={s.between}>
          <Text style={s.note}>{e.title}</Text>
          <Text style={s.money}>{formatVnd(e.amountVnd)}</Text>
        </View>)}
      </Card>
    </View>
  </>
}

const s = StyleSheet.create({
  summary: { overflow: 'hidden', padding: 0, gap: 0 },
  cover: {
    width: '100%', aspectRatio: 2.65, minHeight: 116, maxHeight: 200,
    backgroundColor: t.color.accentTint, overflow: 'hidden',
  },
  phase: { padding: t.spacing.md },
  photo: { height: '100%', width: '100%' },
  coverPressed: { opacity: 0.85 },
  body: { padding: t.layout.cardPadding, gap: t.layout.inlineGap },
  title: { ...t.text.screenTitle, color: t.color.text, flexShrink: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: t.layout.inlineGap },
  between: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between', gap: t.layout.inlineGap },
  progress: { marginBottom: t.spacing.sm },
  next: { flexDirection: 'row', alignItems: 'center', gap: t.layout.inlineGap, minHeight: t.layout.minControlHeight },
  pressed: { backgroundColor: t.color.actionTint },
  marker: {
    width: 40, height: 40, alignItems: 'center', justifyContent: 'center',
    borderRadius: t.radius.control, backgroundColor: t.color.actionTint,
  },
  details: { flex: 1, gap: t.spacing.xxs },
  kicker: { ...t.text.caption, color: t.color.supporting },
  place: { ...t.text.cardTitle, color: t.color.text },
  link: { ...t.text.label, color: t.color.navigation },
  costs: { gap: t.spacing.xs },
  amount: { gap: t.spacing.xxs, maxWidth: '100%' },
  total: { ...t.text.screenTitle, fontVariant: ['tabular-nums'], color: t.color.text },
  money: { ...t.text.label, color: t.color.text, fontVariant: ['tabular-nums'], flexShrink: 1 },
  note: { ...t.text.supporting, color: t.color.supporting, flexShrink: 1 },
})
