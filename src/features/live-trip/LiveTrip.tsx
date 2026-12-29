import { track } from '../../monitoring/metrics'
import { extractTimeHHmm } from '../trips/itineraryValidation'
import type { Trip } from '../../models'
import type { LiveSource } from './useTrip'
import { Button as SharedButton, Card as Panel, FormHeader, Icon, ModalSurface, ProgressBar, SegmentTabs, StatusMessage } from '../../shared/pilot'
import { pilotTheme as theme } from '../../shared/pilotTheme'
import { type ReactNode, useState } from 'react'
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Pressable,
  Switch,
  Platform,
  Linking,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import TripMap from './map/TripMap'
import { itinerary } from './map/routing'
import { useRoadRoute } from './map/useRoadRoute'
import { useTrip } from './useTrip'
import { meters, valid, tripCosts, type Draft, type Stop, type Point } from './model'
import { nativeBuild } from './device/device'
import ExpenseBottomSheet from '../expenses/ExpenseBottomSheet'
import type { ExpenseInput } from '../expenses/localModels'
import { colors, spacing, radius, typography } from '../../shared/theme'

const { primary: blue, primarySoft: pale, ink, muted: gray } = colors
const tabs = ['Tổng quan', 'Lịch trình', 'Bản đồ']
function Button({
  label,
  action,
  light = false,
}: {
  label: string
  action: () => void
  light?: boolean
}) {
  return (
    <SharedButton label={label} onPress={action} variant={light ? "secondary" : "primary"} />
  )
}
function distance(p: Point | null, stop: Stop) {
  if (!valid(stop.location)) return 'Điểm dừng chưa có tọa độ'
  if (!p) return 'Chưa xác định được vị trí của bạn'
  const d = meters(p, stop.location)
  return (d < 1000 ? Math.round(d) + ' m' : (d / 1000).toFixed(1) + ' km') + ' đường thẳng'
}
function Card({
  ordinal,
  featured,
  timeZone,
  stop,
  position,
  label,
  select,
}: {
  timeZone?: string
  featured?: boolean
  ordinal: number
  stop: Stop
  position: Point | null
  label: string
  select: () => void
}) {
  return (
    <Pressable onPress={select} accessibilityRole="button"
      style={({ pressed }) => [s.row, s.stop, featured && s.featured, pressed && s.pressed]}>
      <View style={s.circle}>
        <Text style={s.action}>{ordinal}</Text>
      </View>
      <View style={{ flex: 1, gap: spacing.xs }}>
        <Text style={s.action}>
          Ngày {stop.day} • {extractTimeHHmm(stop.scheduledAt, timeZone) || 'Chưa đặt giờ'} • {label}
        </Text>
        <Text style={featured ? s.current : s.title}>{stop.name}</Text>
        <Text style={s.body}>
          {stop.note ? stop.note + ' • ' : ''}{distance(position, stop)}
        </Text>
      </View>
      <Icon name="forward" color={blue} />
    </Pressable>
  )
}
const money = (n: number) => n.toLocaleString('vi-VN') + ' ₫'
function TripEnd({
  syncNotice,
  onBack,
  entries,
  total,
  stops,
  add,
  home,
  trip,
}: {
  syncNotice: ReactNode
  onBack: () => void
  entries: Draft[]
  total: number
  stops: Stop[]
  add: (stop: Stop) => void
  home: () => void
  trip: Trip
}) {
  const { rows, total: linked } = tripCosts(stops, entries)
  const completed = stops.filter((p) => p.status === 'completed').length
  const date = trip.startDate.split('-').reverse().join('/')
  return (
    <>
      <FormHeader title="Tổng kết chuyến đi" backLabel="Về chuyến đi" close={onBack} />
      <ScrollView contentContainerStyle={s.page}>
        {syncNotice}
        <View style={s.summary}>
          <Text style={[s.action, { color: colors.onPrimary }]}>
            Tổng chi phí chuyến đi
          </Text>
          <Text style={s.total}>{money(total)}</Text>
          <Text style={[s.body, { color: colors.onPrimary }]}>
            {trip.name} • {date} • {completed}/{stops.length} điểm đã đến
          </Text>
        </View>

        <Text style={s.title}>Chi phí từng điểm dừng</Text>
        {rows.map(({ stop, count, amount }) => (
          <View key={stop.id} style={s.costRow}>
            <View style={s.circle}>
              <Text style={s.action}>{stops.indexOf(stop) + 1}</Text>
            </View>
            <View style={{ flexGrow: 1, flexBasis: 112, gap: spacing.xs }}>
              <Text style={s.name}>{stop.name}</Text>
              <Text style={s.body}>
                {extractTimeHHmm(stop.scheduledAt, trip.timeZone) || 'Chưa đặt giờ'} •{' '}
                {stop.status === 'skipped'
                  ? 'Đã bỏ qua'
                  : count
                    ? count + ' khoản chi'
                    : 'Chưa ghi chi phí'}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end', marginLeft: 'auto', maxWidth: '100%' }}>
              <Text style={s.name}>{money(amount)}</Text>
              {stop.status !== 'skipped' && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={'Thêm chi phí tại ' + stop.name}
                  style={s.touch}
                  onPress={() => add(stop)}
                >
                  <Text style={s.action}>+ Thêm chi</Text>
                </Pressable>
              )}
            </View>
          </View>
        ))}
        {total > linked && <Text style={s.body}>Chi phí không gắn với điểm dừng • {money(total - linked)}</Text>}
      </ScrollView>
      <View style={{ paddingHorizontal: spacing.xxl, paddingVertical: spacing.md }}>
        <Button label="Quay lại trang chủ" action={home} />
      </View>
    </>
  )
}
type Props = { onBack: () => void; onHome: () => void }
type ContentProps = Props & {
  sync: { online: boolean; pending: number; syncing: boolean; issue: boolean }
  source: LiveSource
  trip: Trip
  payerId?: string
  ledger: { total: number; entries: Draft[]; members: { id: string; name: string; isActive: boolean }[] }
  save: (stop: Stop, payload: ExpenseInput) => Promise<void>
}

export function LiveContent({ sync, onHome, onBack, source, trip, payerId, ledger, save }: ContentProps) {
  const t = useTrip(source)
  const [tab, setTab] = useState(() => t.stops.some(s => valid(s.location)) ? 2 : 0)
  const [selected, select] = useState<Stop>()
  const stop = t.target
  const plan = stop ? itinerary(t.stops) : null
  const { route, error: routeError, retry } = useRoadRoute(plan?.key)
  const gps = t.permission === 'ready'
  const zoneAlert = gps && (t.zone === 'inside' || t.zone === 'left')
  const done = t.stops.filter((p) => p.status === 'completed').length
  function close() {
    t.showNotice(false)
    select(undefined)
    t.setExpense(undefined)
  }
  const syncNotice = (!sync.online || sync.pending > 0 || sync.issue || sync.syncing) && (
    <StatusMessage tone={sync.issue ? 'error' : !sync.online || sync.pending ? 'warning' : 'info'}
      icon={!sync.online ? 'offline' : sync.issue ? 'error' : 'syncing'}
      message={[
        !sync.online && 'Ngoại tuyến',
        sync.issue && 'Kiểm tra đồng bộ trong mục Chuyến đi',
        sync.online && sync.syncing && 'Đang đồng bộ…',
        sync.pending > 0 && sync.pending + ' thay đổi chưa đồng bộ',
      ].filter(Boolean).join(' · ')} />
  )
  const settings = (
    <Pressable accessibilityRole="button" style={s.touch} onPress={() => (gps ? setTab(0) : t.showNotice(true))}>
      <Text style={[s.action, { textAlign: 'center', paddingVertical: spacing.sm }]}>
        {gps ? (t.position ? 'GPS đang bật' : 'Đang tìm vị trí…') : 'Chọn thủ công  ·  Bật định vị'}
      </Text>
    </Pressable>
  )
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>

      {!stop ? (
        <TripEnd onBack={onBack} syncNotice={syncNotice} total={ledger.total} entries={ledger.entries} stops={t.stops} add={t.setExpense} home={onHome} trip={trip} />
      ) : (
        <>
          <FormHeader close={onBack} backLabel="Về chuyến đi"
            title={['Hành trình trực tiếp', 'Lịch trình', 'Bản đồ lịch trình'][tab]} />
          <View style={s.tabs}>
            <SegmentTabs labels={tabs} selected={tab} onSelect={setTab} />
          </View>
          <ScrollView key={tab} contentContainerStyle={s.page}>
            {tab === 1 && syncNotice}
            {t.message && (
              <Pressable accessibilityRole="button" accessibilityLabel={t.message + ". Đóng thông báo"} accessibilityLiveRegion="polite" onPress={() => t.notify('')} style={s.banner}>
                <Text style={s.body}>{t.message} ×</Text>
              </Pressable>
            )}
            {tab === 2 && (
              <View style={s.map}>
                <TripMap
                  stops={t.stops}
                  path={route?.path}
                  position={t.position}
                  targetId={stop?.id}
                  onSelect={(id) => select(t.stops.find((p) => p.id === id))}
                />
              </View>
            )}
            {tab === 2 && plan && (
              <View style={{ gap: spacing.sm }}>
                {route ? (
                  <Text style={s.name}>
                    Ô tô • {(route.distance / 1000).toFixed(1).replace('.', ',')} km • khoảng{' '}
                    {Math.round(route.duration / 60)} phút
                  </Text>
                ) : routeError ? (
                  <Pressable accessibilityRole="button" style={s.touch} onPress={retry}>
                    <Text style={s.action}>Chưa tải được tuyến đường · Thử lại</Text>
                  </Pressable>
                ) : (
                  <StatusMessage busy message="Đang tính tuyến ô tô…" />
                )}
                <Pressable
                  accessibilityRole="link"
                  style={s.touch}
                  onPress={() =>
                    Linking.openURL(plan.url).then(() => track('maps_opened')).catch(() => t.notify('Không mở được Google Maps.'))
                  }
                >
                  <Text style={s.action}>Mở toàn tuyến trên Google Maps ↗</Text>
                </Pressable>
              </View>
            )}
            <View style={{ gap: spacing.sm }}>
              <Text style={s.name}>{trip.name} · Ngày {stop.day} · {done}/{t.stops.length} điểm đã đến</Text>
              <ProgressBar label="Điểm đã đến" value={done} total={t.stops.length} />
            </View>
            {tab === 1 ? (
              t.stops.map((p, index) => (
                <Card timeZone={trip.timeZone}
                  key={p.id}
                  stop={p}
                  ordinal={index + 1}
                  position={t.position}
                  select={() => select(p)}
                  label={
                    {
                      planned: 'Dự kiến',
                      in_progress: 'Hiện tại',
                      completed: 'Hoàn thành',
                      skipped: 'Đã bỏ qua',
                    }[p.status]
                  }
                />
              ))
            ) : (
              <>
                {zoneAlert && (
                  <View style={s.banner}>
                    <Text style={s.name}>
                      {t.zone === 'inside'
                        ? 'Bạn đã đến gần ' + stop.name
                        : 'Bạn đã rời ' + stop.name + '. Ghi chi phí khi kết thúc chặng?'}
                    </Text>
                    <Button
                      label={
                        t.zone === 'inside' && !t.current
                          ? 'Xác nhận đã đến'
                          : 'Kết thúc và xem chi phí'
                      }
                      action={() =>
                        t.change(
                          stop,
                          t.zone === 'inside' && !t.current ? 'in_progress' : 'completed',
                        )
                      }
                    />
                  </View>
                )}
                <Card featured timeZone={trip.timeZone}
                  stop={stop}
                  ordinal={t.stops.indexOf(stop) + 1}
                  position={t.position}
                  label={t.current ? 'Chặng hiện tại' : 'Điểm kế tiếp'}
                  select={() => select(stop)}
                />
                {valid(stop.location) && (
                  <SharedButton label="Chỉ đường" icon="live"
                    variant={zoneAlert ? 'secondary' : 'primary'} onPress={() => t.directions(stop)} />
                )}
                {t.current && t.next && (
                  <Card timeZone={trip.timeZone}
                    stop={t.next}
                    ordinal={t.stops.indexOf(t.next) + 1}
                    position={t.position}
                    label="Điểm kế tiếp"
                    select={() => select(t.next)}
                  />
                )}
                <Button
                  light={zoneAlert || valid(stop.location)}
                  label={t.current ? 'Hoàn thành chặng' : 'Bắt đầu chặng'}
                  action={() => t.change(stop, t.current ? 'completed' : 'in_progress')}
                />
              </>
            )}
            {settings}
            {/* Background sync must not shift the directions and stop controls under a tap. */}
            {tab !== 1 && syncNotice}
            {tab === 0 && (
              <>
                <Panel>
                <Text style={s.title}>Cài đặt chuyến đi</Text>
                {(['alerts', 'background'] as const).map((k) => (
                  <View style={s.row} key={k}>
                    <View style={{ flex: 1, gap: spacing.xs }}>
                      <Text style={s.name}>
                        {k === 'alerts' ? 'Nhắc lịch' : 'Theo dõi khi chạy nền'}
                      </Text>
                      <Text style={s.body}>
                        {k === 'alerts'
                          ? 'Nhắc trước 10 phút và báo khi đến hoặc rời điểm lúc chạy nền.'
                          : 'Cho phép vị trí “Luôn cho phép” để nhận diện điểm dừng khi chuyển ứng dụng.'}
                      </Text>
                    </View>
                    <Switch
                      accessibilityLabel={k === 'alerts' ? 'Nhắc lịch' : 'Theo dõi khi chạy nền'}
                      disabled={(k === 'background' && !nativeBuild) || Platform.OS === 'web'}
                      value={t[k]}
                      onValueChange={() => t.toggle(k)}
                    />
                  </View>
                ))}
                {!nativeBuild && (
                  <Text style={s.body}>
                    Cài bản Android riêng để thử đầy đủ thông báo và định vị nền.
                  </Text>
                )}
                </Panel>
                <Text style={s.title}>Tổng chi chuyến đi · {money(ledger.total)}</Text>
                {ledger.entries.map(
                  (d, i) => (
                    <Text key={i} style={s.body}>
                      {d.name} • {d.amount.toLocaleString('vi-VN')} ₫
                    </Text>
                  ),
                )}
              </>
            )}
          </ScrollView>
        </>
      )}
      {t.expense && (
        <ExpenseBottomSheet
          visible
          activity={t.expense}
          members={ledger.members}
          defaultPayerId={payerId ?? ledger.members.find(m => m.isActive)?.id}
          onClose={close}
          onSave={async (payload: ExpenseInput) => {
            await save(t.expense!, payload)
            close()
            if (stop) t.notify('Đã lưu vào sổ chi phí.')
          }}
        />
      )}
      <ModalSurface visible={t.notice || !!selected} onRequestClose={close}
        variant={t.notice ? 'dialog' : 'sheet'}
        title={t.notice ? 'Bật định vị để chỉ đường' : selected?.name ?? ''}>
            {t.notice ? (
              <>
                <View style={{ gap: 3, marginBottom: spacing.xs }}>
                  <Text style={s.body}>
                    Cho phép TravelMate truy cập vị trí để tìm đường và gợi ý địa điểm gần bạn. Bạn
                    vẫn có thể xem các điểm dừng đã lên kế hoạch.
                  </Text>
                </View>
                <Button label="Mở cài đặt định vị" action={t.enable} />
                <Button light label="Để sau" action={close} />
              </>
            ) : selected ? (
              <>
                <Text style={s.body}>
                  {extractTimeHHmm(selected.scheduledAt, trip.timeZone) || 'Chưa đặt giờ'} • {distance(t.position, selected)}
                </Text>
                {valid(selected.location) && (
                  <Button
                    label="Chỉ đường"
                    action={() => {
                      t.directions(selected)
                      close()
                    }}
                  />
                )}
                {selected.id !== t.current?.id && !t.current && (
                  <Button
                    light
                    label="Chọn làm chặng hiện tại"
                    action={() => {
                      t.change(selected, 'in_progress')
                      setTab(2)
                      close()
                    }}
                  />
                )}
                {selected.id === stop?.id && (
                  <Button
                    light
                    label="Bỏ qua điểm này"
                    action={() => {
                      t.change(selected, 'skipped')
                      close()
                    }}
                  />
                )}
                <Button light label="Đóng" action={close} />
              </>
            ) : null}
      </ModalSurface>
    </SafeAreaView>
  )
}
const s = StyleSheet.create({
  tabs: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  touch: { minHeight: theme.layout.minTouchSize, justifyContent: 'center' },
  stop: { backgroundColor: colors.surface, padding: spacing.md, borderRadius: radius.lg },
  featured: { borderLeftWidth: 4, borderLeftColor: theme.color.accent, paddingVertical: spacing.lg },
  current: { ...theme.text.screenTitle, color: ink },
  pressed: { backgroundColor: pale },
  summary: { backgroundColor: theme.color.accentDark, borderRadius: radius.lg, padding: spacing.xl, gap: spacing.sm },
  total: { ...typography.headline, color: colors.onPrimary },
  costRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
    flexWrap: 'wrap', backgroundColor: colors.surface, borderRadius: radius.lg,
    padding: spacing.md,
    minHeight: 62,
  },
  body: { color: gray, ...typography.body },
  action: { ...typography.label, color: colors.primaryDark },
  title: { ...typography.section, flexShrink: 1, color: ink },
  name: { ...typography.label, color: ink },
  page: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: 36,
    gap: spacing.lg,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  circle: {
    width: 30,
    height: 30,
    borderRadius: radius.lg,
    backgroundColor: pale,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 60 },
  map: {
    width: '100%',
    height: 330,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.background,
  },
  banner: { minHeight: theme.layout.minTouchSize, backgroundColor: theme.color.accentTint, borderRadius: radius.md, padding: spacing.md, gap: spacing.md },
})
