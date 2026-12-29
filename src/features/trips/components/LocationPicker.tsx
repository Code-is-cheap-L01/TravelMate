import { useEffect, useRef, useState } from 'react'
import { Keyboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { access, settings } from '../../live-trip/device/device'
import * as Location from 'expo-location'
import { Button } from '../../../shared/pilot'
import { colors, radius, spacing, typography } from '../../../shared/theme'
import TripMap from '../../live-trip/map/TripMap'
import { valid, type Point } from '../../live-trip/model'

type Place = { name: string; address: string; point: Point }
type Feature = { geometry?: { coordinates?: number[] }; properties?: Record<string, string> }

function places(features: Feature[]): Place[] {
  return features.flatMap(feature => {
    const [longitude, latitude] = feature.geometry?.coordinates ?? []
    const point = { latitude, longitude }
    const p = feature.properties
    if (!valid(point) || !p?.name) return []
    const address = [...new Set([p.street, p.district, p.city, p.state, p.country].filter(Boolean))].join(', ')
    return [{ name: p.name, address, point }]
  })
}

export function LocationPicker({ name, point, onChange }: {
  name: string
  point: Point | null
  onChange: (value: Point | null) => void
}) {
  const [open, setOpen] = useState(false)
  const [results, setResults] = useState<Place[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<'gps' | 'search'>()
  const [settingsTarget, setSettingsTarget] = useState<'blocked' | 'disabled'>()
  const request = useRef<AbortController | null>(null)
  useEffect(() => {
    setSettingsTarget(undefined)
    setResults([])
    setError('')
    setBusy(undefined)
    return () => request.current?.abort()
  }, [name])
  function choose(value: Point | null) {
    setSettingsTarget(undefined)
    request.current?.abort()
    setBusy(undefined)
    setResults([])
    setError('')
    onChange(value)
    setOpen(!!value)
  }
  async function find(kind: 'gps' | 'search') {
    Keyboard.dismiss()
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setSettingsTarget(undefined)
    setBusy(kind)
    setResults([])
    setError('')
    let timer: ReturnType<typeof setTimeout> | undefined
    const startTimeout = () => {
      timer = setTimeout(() => {
        controller.abort()
        setBusy(undefined)
        setError('Chưa tìm được vị trí. Hãy thử lại hoặc chạm bản đồ để chọn.')
      }, 15000)
    }
    controller.signal.addEventListener('abort', () => clearTimeout(timer))
    try {
      if (kind === 'gps') {
        const permission = await access(true)
        if (controller.signal.aborted) return
        if (permission !== 'ready') {
          if (permission === 'blocked' || permission === 'disabled') setSettingsTarget(permission)
          setError(permission === 'disabled' ? 'Hãy bật định vị trên thiết bị rồi thử lại.'
            : 'Chưa được cấp quyền vị trí. Bạn vẫn có thể chọn trên bản đồ.')
          return
        }
        startTimeout()
        const { coords } = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High, mayShowUserSettingsDialog: false,
        })
        if (!controller.signal.aborted) choose({ latitude: coords.latitude, longitude: coords.longitude })
      } else {
        startTimeout()
        const response = await fetch('https://photon.komoot.io/api/?limit=5&q=' + encodeURIComponent(name.trim()), {
          signal: controller.signal,
          headers: Platform.OS === 'android' ? {
            'User-Agent': 'TravelMate/1.0 (com.codeischeap.travelmate; https://code-is-cheap-l01.github.io/TravelMate/)',
          } : undefined,
        })
        if (controller.signal.aborted) return
        if (response.status === 403 || response.status === 429) {
          setError('Dịch vụ tìm kiếm đang hạn chế truy cập. Hãy chọn trên bản đồ hoặc thử lại sau.')
          return
        }
        if (!response.ok) throw Error('search')
        const matches = places((await response.json()).features)
        if (controller.signal.aborted) return
        setResults(matches)
        if (!matches.length) setError('Không tìm thấy. Thử thêm tên đường hoặc thành phố.')
      }
    } catch {
      if (!controller.signal.aborted) setError(kind === 'gps'
        ? 'Không lấy được vị trí. Bạn có thể chọn trên bản đồ hoặc lưu tên trước.'
        : 'Không tìm kiếm được địa điểm. Hãy kiểm tra kết nối hoặc chọn trên bản đồ.')
    } finally {
      clearTimeout(timer)
      if (!controller.signal.aborted) setBusy(undefined)
    }
  }
  return <View style={s.stack}>
    <Text style={s.label}>{point ? 'Đã ghim vị trí' : 'Vị trí trên bản đồ · Không bắt buộc'}</Text>
    <Text style={s.note}>Khi bấm tìm, tên địa điểm được gửi đến Photon. Bạn cũng có thể tự chọn vị trí trên bản đồ.</Text>
    <Button label="Tìm theo tên" icon="search" variant="secondary" disabled={!!busy || !name.trim()} loading={busy === 'search'} onPress={() => find('search')} />
    {!!results.length && <Text style={s.note}>Chọn kết quả phù hợp · Photon / © OpenStreetMap</Text>}
    {results.map((place, i) => <Pressable key={i} accessibilityRole="button" style={s.result} onPress={() => choose(place.point)}>
      <Text style={s.label}>{place.name}</Text>
      <Text style={s.note}>{place.address}</Text>
    </Pressable>)}
    {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    {settingsTarget && Platform.OS !== 'web' && <Button variant="secondary"
      label={settingsTarget === 'blocked' ? 'Mở cài đặt quyền' : 'Mở cài đặt định vị'}
      onPress={() => void settings(settingsTarget === 'disabled').catch(() => setError('Hãy mở Cài đặt trên thiết bị để bật quyền vị trí.'))} />}
    <Button icon="trips" label={open ? 'Thu gọn bản đồ' : point ? 'Xem và chỉnh ghim' : 'Chọn trên bản đồ'} variant="quiet"
      onPress={() => { Keyboard.dismiss(); setOpen(!open) }} />
    {open && <>
      <Text style={s.note}>Chạm để đặt hoặc di chuyển ghim. Phóng to để chọn chính xác.</Text>
      <View style={s.map}><TripMap stops={[]} position={null} pin={point} onPick={choose} /></View>
      <Button icon="stop" label="Dùng vị trí hiện tại" disabled={!!busy} loading={busy === 'gps'} variant="secondary" onPress={() => find('gps')} />
    </>}
    {point && <Button label="Bỏ ghim" variant="quiet" onPress={() => choose(null)} />}
  </View>
}
const s = StyleSheet.create({
  stack: { gap: spacing.sm, marginTop: spacing.md },
  label: { ...typography.label, color: colors.ink },
  note: { ...typography.caption, color: colors.muted },
  error: { ...typography.body, color: colors.danger },
  result: { minHeight: 48, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.primarySoft },
  map: { height: 330, borderRadius: radius.md, overflow: 'hidden' },
})
