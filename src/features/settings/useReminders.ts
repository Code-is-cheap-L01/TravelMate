import { useEffect, useState } from 'react'
import { useStore } from 'zustand'
import type { createAccountSync } from '../../storage/sync'
import { accountView } from '../trips/accountView'
import { legs } from '../live-trip/model'
import * as device from '../live-trip/device/device'

type Engine = ReturnType<typeof createAccountSync>
let scheduled = Promise.resolve()

// Serialize native updates across trip selection, foreground screens and logout.
export function useReminders(engine: Engine, userId?: string) {
  const data = useStore(engine.store, state => state.data)
  const [warning, setWarning] = useState('')
  const alerts = !!data?.alerts
  const background = !!data?.background
  const stops = data && userId ? accountView(data, userId).stops : []
  const scheduleKey = JSON.stringify(stops.map(s => [s.id, s.name, s.scheduledAt, s.status, s.location]))
  useEffect(() => {
    let stale = false
    scheduled = scheduled.then(async () => {
      if (stale) return
      if (!userId) setWarning('')
      device.write('alerts', String(alerts))
      const target = legs(stops).target
      const results = await Promise.allSettled([
        device.schedule(stops, alerts),
        device.register(background ? target : undefined),
      ])
      if (stale || !userId) return
      const failed = results[0].status === 'rejected' && alerts
      const geoFailed = results[1].status === 'rejected' && background
      if (failed || geoFailed) {
        await engine.preferences({ alerts: alerts && !failed, background: background && !geoFailed })
        setWarning('Không thể cập nhật nhắc lịch hoặc vùng theo dõi. Kiểm tra quyền của ứng dụng.')
      }
    }).catch(() => { if (!stale) setWarning('Không cập nhật được cài đặt trên máy.') })
    return () => { stale = true }
  }, [engine, userId, alerts, background, scheduleKey])
  async function toggleReminder(kind: 'alerts' | 'background') {
    setWarning('')
    const enabled = kind === 'alerts' ? alerts : background
    if (!enabled && !await (kind === 'alerts' ? device.allowAlerts() : device.allowBackground())) {
      throw Error('Bạn cần cấp quyền trong cài đặt thiết bị.')
    }
    await engine.preferences({ [kind]: !enabled })
  }
  return { alerts, background, warning, toggleReminder }
}
