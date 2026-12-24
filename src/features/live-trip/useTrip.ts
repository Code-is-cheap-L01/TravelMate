import { track } from '../../monitoring/metrics'
import { useAccount } from '../../store/AccountProvider'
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


export interface LiveSource {
  stops: Stop[]
  change: (stop: Stop, status: Exclude<Stop['status'], 'planned'>) => Promise<void>
}
export function useTrip(source: LiveSource) {
  const { stops } = source
  const { current, next, target } = legs(stops)
  const [active, setActive] = useState(AppState.currentState !== 'background')
  const [refresh, recheck] = useState(0)
  const [permission, setPermission] = useState<Access>('ask')
  const [position, setPosition] = useState<Point | null>(null)
  const [zone, setZone] = useState<Zone>('unknown')
  const { alerts, background, toggleReminder } = useAccount()!.reminders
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
  async function enable() {
    showNotice(false)
    try {
      const p = await device.access(true)
      track('gps_permission', { status: p })
      setPermission(p)
      if (p === 'blocked' || p === 'disabled') await device.settings(p === 'disabled')
      else if (p !== 'ready') notify('Chưa có vị trí. Bạn vẫn có thể chọn điểm thủ công.')
    } catch {
      notify('Hãy bật quyền vị trí trong cài đặt thiết bị hoặc trình duyệt.')
    }
    recheck((n) => n + 1)
  }
  async function toggle(kind: 'background' | 'alerts') {
    if (kind === 'background' && !background && permission !== 'ready') {
      showNotice(true)
      return
    }
    try { await toggleReminder(kind) }
    catch { notify('Kiểm tra quyền thông báo hoặc vị trí nền trong cài đặt thiết bị.') }
  }
  async function change(stop: Stop, status: 'completed' | 'in_progress' | 'skipped') {
    if (status !== 'in_progress' || stop.id !== target?.id)
      device.write('zone:' + stop.id, 'unknown')
    try { await source.change(stop, status) } catch (err) {
        notify(err instanceof Error ? err.message : 'Không lưu được chặng.')
        return
      }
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
  }
}
