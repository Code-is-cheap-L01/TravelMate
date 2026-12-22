import React, { useState } from 'react'
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Pressable,
  Modal,
  TextInput,
  StatusBar,
  Switch,
  Platform,
  Linking,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useFonts } from 'expo-font'
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular'
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold'
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold'
import TripMap from './map/TripMap'
import { itinerary } from './map/routing'
import { useRoadRoute } from './map/useRoadRoute'
import { useTrip } from './useTrip'
import { meters, valid, tripCosts, type Stop, type Point } from './model'
import { nativeBuild, read, write } from './device/device'

const blue = '#006ffd',
  pale = '#eaf2ff',
  ink = '#1f2024',
  gray = '#71727a'
const semi = 'Inter_600SemiBold',
  bold = 'Inter_700Bold'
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
    <Pressable
      accessibilityRole="button"
      onPress={action}
      style={({ pressed }) => [
        s.button,
        { backgroundColor: light ? pale : blue, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <Text style={[s.action, { color: light ? blue : 'white' }]}>{label}</Text>
    </Pressable>
  )
}
function distance(p: Point | null, stop: Stop) {
  if (!valid(stop.location)) return 'Chưa có tọa độ'
  if (!p) return 'Chưa có vị trí'
  const d = meters(p, stop.location)
  return (d < 1000 ? Math.round(d) + ' m' : (d / 1000).toFixed(1) + ' km') + ' đường thẳng'
}
function Card({
  stop,
  position,
  label,
  select,
}: {
  stop: Stop
  position: Point | null
  label: string
  select: () => void
}) {
  return (
    <Pressable onPress={select} accessibilityRole="button" style={s.row}>
      <View style={s.circle}>
        <Text style={s.action}>{stop.position}</Text>
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={s.action}>
          {stop.scheduledAt.slice(11, 16)} • {label}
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
  stops,
  add,
  home,
  reset,
}: {
  stops: Stop[]
  add: (stop: Stop) => void
  home?: () => void
  reset: () => void
}) {
  const [atHome, setHome] = useState(false)
  const { rows, total } = tripCosts(stops, JSON.parse(read('drafts') ?? '[]'))
  const completed = stops.filter((p) => p.status === 'completed').length
  const date = stops[0].scheduledAt.slice(0, 10).split('-').reverse().join('/')
  return (
    <>
      <View style={s.header}>
        <Text style={s.title}>{atHome ? 'Trang chủ' : 'Tổng kết chuyến đi'}</Text>
      </View>
      <ScrollView key={String(atHome)} contentContainerStyle={s.page}>
        {atHome && <Text style={s.brand}>TravelMate</Text>}
        <View style={s.summary}>
          <Text style={[s.action, { color: 'white' }]}>
            {atHome ? 'Đà Lạt • Đã kết thúc' : 'Tổng chi phí đã ghi'}
          </Text>
          <Text style={s.total}>{money(total)}</Text>
          <Text style={[s.body, { color: 'white' }]}>
            {atHome ? '' : 'Đà Lạt  •  '}
            {date} • {completed}/{stops.length} điểm đã đến
          </Text>
        </View>
        {atHome ? (
          <>
            <Button label="Xem lại tổng kết" action={() => setHome(false)} />
            <Button light label="Đặt lại lịch trình mẫu" action={reset} />
          </>
        ) : (
          <>
            <Text style={s.title}>Chi phí từng điểm dừng</Text>
            {rows.map(({ stop, count, amount }) => (
              <View key={stop.id} style={s.costRow}>
                <View style={s.circle}>
                  <Text style={s.action}>{stop.position}</Text>
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={s.name}>{stop.name}</Text>
                  <Text style={s.body}>
                    {stop.scheduledAt.slice(11, 16)} •{' '}
                    {stop.status === 'skipped'
                      ? 'Đã bỏ qua'
                      : count
                        ? count + ' khoản chi'
                        : 'Chưa ghi chi phí'}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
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
            <Text style={s.body}>Tổng cộng từ các khoản đã lưu trên máy cho chuyến đi này.</Text>
          </>
        )}
      </ScrollView>
      {!atHome && (
        <View style={{ paddingHorizontal: 24, paddingVertical: 12 }}>
          <Button label="Quay lại trang chủ" action={home ?? (() => setHome(true))} />
        </View>
      )}
    </>
  )
}
type Props = { onExpense?: (stop: Stop) => void; onHome?: () => void }
export default function LiveTrip({ onExpense, onHome }: Props) {
  const t = useTrip()
  const [loaded, error] = useFonts({ Inter_400Regular, Inter_600SemiBold, Inter_700Bold })
  const [tab, setTab] = useState(2)
  const [selected, select] = useState<Stop>()
  const [amount, setAmount] = useState('')
  const [confirm, askReset] = useState(false)
  const stop = t.target
  const plan = stop ? itinerary(t.stops) : null
  const { route, error: routeError, retry } = useRoadRoute(plan?.key)
  const gps = t.permission === 'ready'
  const done = t.stops.filter((p) => p.status === 'completed').length
  function close() {
    t.showNotice(false)
    select(undefined)
    t.setExpense(undefined)
    setAmount('')
    askReset(false)
  }
  function save() {
    if (!t.expense || !Number.isSafeInteger(Number(amount)) || Number(amount) <= 0) return
    const drafts = JSON.parse(read('drafts') ?? '[]')
    write(
      'drafts',
      JSON.stringify([
        ...drafts,
        {
          stopId: t.expense.id,
          tripKey: t.stops[0].createdAt,
          name: t.expense.name,
          amount: Number(amount),
          createdAt: new Date().toISOString(),
        },
      ]),
    )
    close()
    if (stop) t.notify('Đã lưu bản nháp trên máy. Xem trong Tổng quan.')
  }
  if (!loaded && !error) return null
  const settings = (
    <Pressable accessibilityRole="button" onPress={() => (gps ? setTab(0) : t.showNotice(true))}>
      <Text style={[s.action, { textAlign: 'center', paddingVertical: 10 }]}>
        {gps ? (t.position ? 'GPS đang bật' : 'Đang tìm vị trí…') : 'Chọn thủ công  ·  Bật định vị'}
      </Text>
    </Pressable>
  )
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: 'white' }}>
      <StatusBar barStyle="dark-content" />
      {!stop ? (
        <TripEnd stops={t.stops} add={t.setExpense} home={onHome} reset={() => askReset(true)} />
      ) : (
        <>
          <View style={s.header}>
            {tab !== 0 && (
              <Pressable
                onPress={() => setTab(0)}
                hitSlop={10}
                accessibilityLabel="Về tổng quan"
                style={{ position: 'absolute', left: 22 }}
              >
                <Text style={{ fontSize: 26, color: blue }}>‹</Text>
              </Pressable>
            )}
            <Text style={[s.title, { fontFamily: semi }]}>
              {['Live Trip Mode', 'Lịch trình', 'Bản đồ lịch trình'][tab]}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', marginHorizontal: 24 }}>
            {tabs.map((name, i) => (
              <Pressable
                key={name}
                accessibilityRole="tab"
                accessibilityState={{ selected: tab === i }}
                style={[s.tab, { borderBottomColor: tab === i ? blue : 'transparent' }]}
                onPress={() => setTab(i)}
              >
                <Text style={tab === i ? s.action : s.body}>{name}</Text>
              </Pressable>
            ))}
          </View>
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
              <View style={{ gap: 6 }}>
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
                    Linking.openURL(plan.url).catch(() => t.notify('Không mở được Google Maps.'))
                  }
                >
                  <Text style={s.action}>Mở toàn tuyến trên Google Maps ↗</Text>
                </Pressable>
              </View>
            )}
            <Text style={s.name}>
              Ngày 1 • {t.stops[0].scheduledAt.slice(5, 10).split('-').reverse().join('/')} • {done}
              /{t.stops.length} điểm đã đến
            </Text>
            {tab === 1 ? (
              t.stops.map((p) => (
                <Card
                  key={p.id}
                  stop={p}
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
                <Card
                  stop={stop}
                  position={t.position}
                  label={t.current ? 'Chặng hiện tại' : 'Điểm kế tiếp'}
                  select={() => select(stop)}
                />
                {valid(stop.location) && (
                  <Button label="Chỉ đường" action={() => t.directions(stop)} />
                )}
                {t.current && t.next && (
                  <Card
                    stop={t.next}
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
                    <View style={{ flex: 1, gap: 4 }}>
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
                <Text style={s.name}>Chi phí nháp trên máy</Text>
                {(JSON.parse(read('drafts') ?? '[]') as { name: string; amount: number }[]).map(
                  (d, i) => (
                    <Text key={i} style={s.body}>
                      {d.name} • {d.amount.toLocaleString('vi-VN')} ₫
                    </Text>
                  ),
                )}
                <Button light label="Đặt lại lịch trình mẫu" action={() => askReset(true)} />
              </>
            )}
          </ScrollView>
        </>
      )}
      <Modal
        visible={t.notice || !!selected || !!t.expense || confirm}
        transparent
        onRequestClose={close}
      >
        <View style={s.overlay}>
          <View style={s.dialog}>
            {t.notice ? (
              <>
                <View style={{ gap: 3, marginBottom: 4 }}>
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
                  {selected.scheduledAt.slice(11, 16)} • {distance(t.position, selected)}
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
                {selected.id !== t.current?.id && (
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
            ) : t.expense ? (
              <>
                <Text style={s.title}>Ghi chi phí tại {t.expense.name}?</Text>
                {onExpense ? (
                  <Button
                    label="Ghi chi phí"
                    action={() => {
                      onExpense(t.expense!)
                      close()
                    }}
                  />
                ) : (
                  <>
                    <TextInput
                      keyboardType="number-pad"
                      accessibilityLabel="Số tiền (VND)"
                      placeholder="Số tiền (VND)"
                      placeholderTextColor={gray}
                      style={[s.banner, { color: ink }]}
                      value={amount}
                      onChangeText={(v) => setAmount(v.replace(/\D/g, '').slice(0, 12))}
                    />
                    {Number(amount) > 0 && <Button label="Lưu bản nháp" action={save} />}
                  </>
                )}
                <Button light label="Để sau" action={close} />
              </>
            ) : confirm ? (
              <>
                <Text style={s.title}>Đặt lại tiến độ? Các chi phí nháp vẫn được giữ.</Text>
                <Button
                  label="Đặt lại"
                  action={() => {
                    t.reset()
                    t.notify('')
                    setTab(2)
                    close()
                  }}
                />
                <Button light label="Hủy" action={close} />
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  )
}
const s = StyleSheet.create({
  brand: { fontFamily: bold, fontSize: 26, color: blue },
  summary: { backgroundColor: blue, borderRadius: 18, padding: 20, gap: 8 },
  total: { fontFamily: bold, fontSize: 28, color: 'white' },
  costRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    borderBottomColor: '#e7eaf0',
    borderBottomWidth: 1,
    paddingBottom: 16,
    minHeight: 62,
  },
  body: { fontFamily: 'Inter_400Regular', color: gray, fontSize: 12, lineHeight: 17.4 },
  action: { fontFamily: semi, fontSize: 12, color: blue, lineHeight: 17.4 },
  title: { fontFamily: bold, fontSize: 16, lineHeight: 23.2, color: ink },
  name: { fontFamily: semi, fontSize: 14, color: ink, lineHeight: 20.3 },
  header: { height: 56, alignItems: 'center', justifyContent: 'center' },
  tab: {
    flex: 1,
    height: 34,
    alignItems: 'center',
    justifyContent: 'flex-end',
    borderBottomWidth: 2,
    paddingBottom: 2,
  },
  page: {
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 36,
    gap: 16,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  button: {
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  circle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: pale,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60 },
  map: {
    width: '100%',
    height: 330,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#edf2f7',
  },
  banner: { backgroundColor: pale, borderRadius: 12, padding: 12, gap: 12 },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  dialog: {
    width: '100%',
    maxWidth: 327,
    backgroundColor: 'white',
    padding: 24,
    borderRadius: 12,
    gap: 12,
  },
})
