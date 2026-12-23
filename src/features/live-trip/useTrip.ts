import { useEffect, useState } from 'react'
import { AppState, Linking, Platform } from 'react-native'
import * as device from './device/device'
import {
  detect,
  legs,
  meters,
  navigate,
  valid,
  type Access,
  type Point,
  type Stop,
  type Zone,
} from './model'
import { useTripStore } from '../../store/tripStore'

let sync = Promise.resolve()
export interface LiveSource {
  stops: Stop[]
  change: (stop: Stop, status: Exclude<Stop['status'], 'planned'>) => Promise<void>
}
export function useTrip(source?: LiveSource) {
  const sampleStops = useTripStore(state => state.stops)
  const stops = source?.stops ?? sampleStops
  const changeStop = useTripStore(state => state.changeStop)
  const resetItinerary = useTripStore(state => state.resetItinerary)
  const { current, next, target } = legs(stops)
  const [active, setActive] = useState(AppState.currentState !== 'background')
  const [refresh, recheck] = useState(0)
  const [permission, setPermission] = useState<Access>('ask')
  const [position, setPosition] = useState<Point | null>(null)
  const [zone, setZone] = useState<Zone>('unknown')
  const [alerts, setAlerts] = useState(() => device.read('alerts') === 'true')
  const [background, setBackground] = useState(() => device.read('background') === 'true')
  const [message, notify] = useState('')
  const [notice, showNotice] = useState(false)
  const [expense, setExpense] = useState<Stop>()
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setActive(s === 'active'))
    return () => sub.remove()
  }, [])
  useEffect(() => {
    if (!active || !target) return
    let disposed = false
    device.access().then((p) => {
      if (disposed) return
      setPermission(p)
      if (!device.read('intro')) {
        device.write('intro', 'seen')
        showNotice(p !== 'ready')
      }
    })
    return () => {
      disposed = true
    }
  }, [active, refresh, !!target])
  useEffect(() => {
    let disposed = false,
      sub: { remove: () => void } | undefined
    setPosition(null)
    const key = 'zone:' + target?.id
    let last = (device.read(key) as Zone) ?? 'unknown'
    setZone(last)
    if (!active || permission !== 'ready' || !target) return
    const fail = (terminal: boolean) => {
      if (!disposed) {
        setPosition(null)
        if (terminal) setPermission('error')
        else recheck((n) => n + 1)
      }
    }
    device
      .watch((coords) => {
        if (disposed || !valid(coords)) return
        setPosition(coords)
        if (!valid(target.location)) return
        const updated = detect(last, meters(coords, target.location), coords.accuracy)
        if (last !== updated) {
          last = updated
          device.write(key, last)
          setZone(last)
        }
      }, fail)
      .then((w) => {
        if (disposed) w.remove()
        else sub = w
      })
      .catch(() => fail(true))
    return () => {
      disposed = true
      sub?.remove()
    }
  }, [active, permission, target])
  useEffect(() => {
    device.write('alerts', String(alerts))
    device.write('background', String(background))
    if (!active) return
    let stale = false
    sync = sync.then(async () => {
      if (stale) return
      try {
        await device.register(background && permission === 'ready' ? target : undefined)
      } catch {
        if (!stale) {
          if (background) setBackground(false)
          notify('Không thể cập nhật vùng theo dõi. Kiểm tra quyền vị trí nền.')
        }
      }
      try {
        await device.schedule(stops, alerts)
      } catch {
        if (!stale) {
          if (alerts) setAlerts(false)
          notify('Không thể cập nhật nhắc lịch. Kiểm tra quyền thông báo.')
        }
      }
    })
    return () => {
      stale = true
    }
  }, [active, alerts, background, stops, permission, target])
  async function enable() {
    showNotice(false)
    try {
      const p = await device.access(true)
      setPermission(p)
      if (p === 'blocked' || p === 'disabled') await device.settings(p === 'disabled')
      else if (p !== 'ready') notify('Chưa có vị trí. Bạn vẫn có thể chọn điểm thủ công.')
    } catch {
      notify('Hãy bật quyền vị trí trong cài đặt thiết bị hoặc trình duyệt.')
    }
    recheck((n) => n + 1)
  }
  async function toggle(kind: 'background' | 'alerts') {
    const bg = kind === 'background'
    const set = bg ? setBackground : setAlerts
    if (bg ? background : alerts) {
      set(false)
      return
    }
    if (bg && permission !== 'ready') {
      showNotice(true)
      return
    }
    try {
      if (await (bg ? device.allowBackground() : device.allowAlerts())) {
        set(true)
        return
      }
    } catch {}
    notify(
      bg
        ? 'Cần bản cài Android và quyền vị trí “Luôn cho phép”.'
        : 'Chưa được phép gửi thông báo trên thiết bị này.',
    )
  }
  async function change(stop: Stop, status: 'completed' | 'in_progress' | 'skipped') {
    if (status !== 'in_progress' || stop.id !== target?.id)
      device.write('zone:' + stop.id, 'unknown')
    if (source) {
      try { await source.change(stop, status) } catch (err) {
        notify(err instanceof Error ? err.message : 'Không lưu được chặng.')
        return
      }
    } else changeStop(stop.id, status)
    if (status === 'completed') setExpense(stop)
  }
  async function directions(stop: Stop) {
    const open = async (url: string) => {
      if (Platform.OS === 'web' && url.startsWith('google.navigation:')) throw Error('Use Maps URL')
      await Linking.openURL(url)
    }
    if (!(await navigate(stop.location, open)))
      notify('Không mở được bản đồ. Kiểm tra tọa độ và trình duyệt.')
  }
  function reset() {
    stops.forEach((s) => device.write('zone:' + s.id, 'unknown'))
    resetItinerary()
  }
  return {
    stops,
    current,
    next,
    target,
    permission,
    position,
    zone,
    alerts,
    background,
    message,
    notify,
    notice,
    showNotice,
    expense,
    setExpense,
    enable,
    toggle,
    change,
    directions,
    reset,
  }
}
