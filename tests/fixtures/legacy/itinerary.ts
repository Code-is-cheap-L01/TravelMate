import type { ScheduledStop } from '../../../src/models'
import { DEMO_TRIP_ID } from './demoTrip.ts'

export function sample(now = new Date()): ScheduledStop[] {
  const local = new Date(+now + 7 * 3600000)
  if (local.getUTCHours() >= 15) local.setUTCDate(local.getUTCDate() + 1)
  const day = local.toISOString().slice(0, 10)
  const places: [string, string, string, number, number][] = [
    ['Nhận phòng khách sạn', 'Đà Lạt', '09:00', 11.9416, 108.4383],
    ['Tiệm cà phê Túi Mơ To', 'Cà phê', '10:30', 11.9464, 108.4805],
    ['Crazy House', 'Tham quan', '13:00', 11.9358, 108.4308],
    ['Quảng trường Lâm Viên', 'Dạo phố', '15:00', 11.9389, 108.4453],
  ]
  return places.map(([name, note, time, latitude, longitude], i) => ({
    id: 'b549bfa0-94ce-4509-a603-8d433a81920' + i,
    tripId: DEMO_TRIP_ID,
    day: 1,
    position: i + 1,
    name,
    note,
    scheduledAt: day + 'T' + time + ':00+07:00',
    location: { latitude, longitude },
    status: i === 0 ? 'in_progress' : 'planned',
    version: 1,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  }))
}
export function advance(
  stops: ScheduledStop[],
  id: string,
  status: 'completed' | 'in_progress' | 'skipped',
) {
  return stops.map((s) =>
    s.id === id
      ? { ...s, status }
      : s.status === 'in_progress' && status === 'in_progress'
        ? { ...s, status: 'planned' as const }
        : s,
  )
}
