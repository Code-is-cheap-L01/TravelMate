import { track } from '../../monitoring/metrics'
import { extractTimeHHmm } from '../trips/itineraryValidation'
import type { Trip } from '../../models'
import type { LiveSource } from './useTrip'
import { SegmentTabs } from '../../shared/Navigation'
import React, { useState } from 'react'
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Pressable,
  Modal,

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
import { Button as SharedButton } from '../../shared/Primitives'
import { colors, spacing, radius, typography, fonts } from '../../shared/theme'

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
  if (!valid(stop.location)) return 'Chưa có tọa độ'
  if (!p) return 'Chưa có vị trí'
  const d = meters(p, stop.location)
  return (d < 1000 ? Math.round(d) + ' m' : (d / 1000).toFixed(1) + ' km') + ' đường thẳng'
}
function Card({
  ordinal,
  timeZone,
  stop,
  position,
  label,
  select,
}: {
  timeZone?: string
  ordinal: number
  stop: Stop
  position: Point | null
  label: string
  select: () => void
}) {
  return (
    <Pressable onPress={select} accessibilityRole="button" style={s.row}>
      <View style={s.circle}>
        <Text style={s.action}>{ordinal}</Text>
      </View>
      <View style={{ flex: 1, gap: spacing.xs }}>
        <Text style={s.action}>
          Ngày {stop.day} • {extractTimeHHmm(stop.scheduledAt, timeZone) || 'Chưa đặt giờ'} • {label}
        </Text>
        <Text style={s.name}>{stop.name}</Text>
        <Text style={s.body}>
          {stop.note} • {distance(position, stop)}
        </Text>
      </View>
    </Pressable>
  )
}
const money = (n: number) => n.toLocaleString('vi-VN') + ' ₫'
function TripEnd({
  entries,
  total,
  stops,
  add,
  home,
  trip,
}: {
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
      <View style={s.header}>
        <Text style={s.title}>Tổng kết chuyến đi</Text>
      </View>
      <ScrollView contentContainerStyle={s.page}>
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
            <View style={{ flex: 1, gap: spacing.xs }}>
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
            <View style={{ alignItems: 'flex-end', gap: spacing.xs }}>
              <Text style={s.name}>{money(amount)}</Text>
              {stop.status !== 'skipped' && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={'Thêm chi phí tại ' + stop.name}
                  hitSlop={8}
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
  source: LiveSource
  trip: Trip
  payerId?: string
  ledger: { total: number; entries: Draft[]; members: { id: string; name: string; isActive: boolean }[] }
  save: (stop: Stop, payload: ExpenseInput) => Promise<void>
}

export function LiveContent({ onHome, onBack, source, trip, payerId, ledger, save }: ContentProps) {
  const t = useTrip(source)
  const [tab, setTab] = useState(() => t.stops.some(s => valid(s.location)) ? 2 : 0)
  const [selected, select] = useState<Stop>()
  const stop = t.target
  const plan = stop ? itinerary(t.stops) : null
  const { route, error: routeError, retry } = useRoadRoute(plan?.key)
  const gps = t.permission === 'ready'
  const done = t.stops.filter((p) => p.status === 'completed').length
  function close() {
    t.showNotice(false)
    select(undefined)
    t.setExpense(undefined)
  }
  const settings = (
    <Pressable accessibilityRole="button" onPress={() => (gps ? setTab(0) : t.showNotice(true))}>
      <Text style={[s.action, { textAlign: 'center', paddingVertical: spacing.sm }]}>
        {gps ? (t.position ? 'GPS đang bật' : 'Đang tìm vị trí…') : 'Chọn thủ công  ·  Bật định vị'}
      </Text>
    </Pressable>
  )
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }}>

      {!stop ? (
        <TripEnd total={ledger.total} entries={ledger.entries} stops={t.stops} add={t.setExpense} home={onHome} trip={trip} />
      ) : (
        <>
          <View style={s.header}>
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              hitSlop={10}
              accessibilityLabel="Về chuyến đi"
              style={{ position: 'absolute', left: 22 }}
            >
              <Text style={{ fontSize: 26, color: blue }}>‹</Text>
            </Pressable>
            <Text style={[s.title, { fontFamily: fonts.medium }]}>
              {['Hành trình trực tiếp', 'Lịch trình', 'Bản đồ lịch trình'][tab]}
            </Text>
          </View>
          <SegmentTabs labels={tabs} selected={tab} onSelect={setTab} />
          <ScrollView key={tab} contentContainerStyle={s.page}>
            {t.message && (
              <Pressable onPress={() => t.notify('')} style={s.banner}>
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
                  <Pressable accessibilityRole="button" onPress={retry}>
                    <Text style={s.action}>Chưa tải được tuyến đường · Thử lại</Text>
                  </Pressable>
                ) : (
                  <Text style={s.body}>Đang tính tuyến ô tô…</Text>
                )}
                <Pressable
                  accessibilityRole="link"
                  hitSlop={6}
                  onPress={() =>
                    Linking.openURL(plan.url).then(() => track('maps_opened')).catch(() => t.notify('Không mở được Google Maps.'))
                  }
                >
                  <Text style={s.action}>Mở toàn tuyến trên Google Maps ↗</Text>
                </Pressable>
              </View>
            )}
            <Text style={s.name}>
              Ngày {stop.day} • {trip.name} • {done}
              /{t.stops.length} điểm đã đến
            </Text>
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
                {gps && (t.zone === 'inside' || t.zone === 'left') && (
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
                <Card timeZone={trip.timeZone}
                  stop={stop}
                  ordinal={t.stops.indexOf(stop) + 1}
                  position={t.position}
                  label={t.current ? 'Chặng hiện tại' : 'Điểm kế tiếp'}
                  select={() => select(stop)}
                />
                {valid(stop.location) && (
                  <Button label="Chỉ đường" action={() => t.directions(stop)} />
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
                  light
                  label={t.current ? 'Hoàn thành chặng' : 'Bắt đầu chặng'}
                  action={() => t.change(stop, t.current ? 'completed' : 'in_progress')}
                />
              </>
            )}
            {settings}
            {tab === 0 && (
              <>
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
                <Text style={s.name}>Chi phí hành trình</Text>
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
      <Modal
        visible={t.notice || !!selected}
        transparent
        onRequestClose={close}
      >
        <View style={s.overlay}>
          <View style={s.dialog}>
            {t.notice ? (
              <>
                <View style={{ gap: 3, marginBottom: spacing.xs }}>
                  <Text style={s.title}>Bật định vị để chỉ đường</Text>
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
                <Text style={s.title}>{selected.name}</Text>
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
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  )
}
const s = StyleSheet.create({
  summary: { backgroundColor: blue, borderRadius: radius.lg, padding: spacing.xl, gap: spacing.sm },
  total: { ...typography.headline, color: colors.onPrimary },
  costRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    paddingBottom: spacing.lg,
    minHeight: 62,
  },
  body: { color: gray, ...typography.caption },
  action: { ...typography.badge, color: blue },
  title: { ...typography.subtitle, flexShrink: 1, color: ink },
  name: { ...typography.label, color: ink },
  header: { minHeight: 56, paddingHorizontal: 48, paddingVertical: spacing.sm, alignItems: 'center', justifyContent: 'center' },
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
  banner: { backgroundColor: pale, borderRadius: radius.md, padding: spacing.md, gap: spacing.md },
  overlay: {
    flex: 1,
    backgroundColor: colors.scrim,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xxl,
  },
  dialog: {
    width: '100%',
    maxWidth: 327,
    backgroundColor: colors.surface,
    padding: spacing.xxl,
    borderRadius: radius.md,
    gap: spacing.md,
  },
})
