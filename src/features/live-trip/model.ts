export type Point = { latitude: number; longitude: number }
export type Stop = {
  id: string
  day: number
  position: number
  name: string
  note: string
  scheduledAt: string
  location: Point | null
  status: 'planned' | 'in_progress' | 'completed' | 'skipped'
  version: number
  createdAt: string
  updatedAt: string
}
export function sample(now = new Date()): Stop[] {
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
export function valid(p: Point | null): p is Point {
  return (
    !!p &&
    Number.isFinite(p.latitude) &&
    Number.isFinite(p.longitude) &&
    Math.abs(p.latitude) <= 90 &&
    Math.abs(p.longitude) <= 180
  )
}
export function meters(a: Point, b: Point) {
  const r = Math.PI / 180
  const h =
    Math.sin(((a.latitude - b.latitude) * r) / 2) ** 2 +
    Math.cos(a.latitude * r) *
      Math.cos(b.latitude * r) *
      Math.sin(((a.longitude - b.longitude) * r) / 2) ** 2
  return 12742000 * Math.asin(Math.sqrt(Math.min(1, h)))
}
export type Zone = 'unknown' | 'outside' | 'inside' | 'left'
export function detect(zone: Zone, d: number, accuracy: number | null): Zone {
  if (
    accuracy === null ||
    !Number.isFinite(accuracy) ||
    accuracy < 0 ||
    accuracy > 50 ||
    !Number.isFinite(d) ||
    d < 0
  )
    return zone
  if (d <= 100) return 'inside'
  if (d >= 150) return zone === 'inside' ? 'left' : zone === 'unknown' ? 'outside' : zone
  return zone
}
// Native Android geofences can emit an initial exit or repeat an event.
export function transition(previous: string | null, enter: boolean): Zone | null {
  if (enter) return previous === 'inside' ? null : 'inside'
  return previous === 'inside' ? 'left' : null
}
export function legs(stops: Stop[]) {
  const current = stops.find((s) => s.status === 'in_progress')
  const next = stops.find((s) => s.status === 'planned')
  return { current, next, target: current ?? next }
}
export type Draft = {
  stopId: string
  name: string
  amount: number
  createdAt: string
  tripKey?: string
}

// The demo reuses stop IDs on reset. Its creation timestamp identifies one run.
export function tripCosts(stops: Stop[], drafts: Draft[]) {
  const tripKey = stops[0]?.createdAt
  const rows = stops.map((stop) => {
    const entries = drafts.filter(
      (d) =>
        d.stopId === stop.id &&
        (d.tripKey ? d.tripKey === tripKey : d.createdAt >= tripKey) &&
        Number.isSafeInteger(d.amount) &&
        d.amount > 0,
    )
    return { stop, count: entries.length, amount: entries.reduce((sum, d) => sum + d.amount, 0) }
  })
  return { rows, total: rows.reduce((sum, row) => sum + row.amount, 0) }
}
export function advance(
  stops: Stop[],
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
export type Access = 'ask' | 'blocked' | 'disabled' | 'ready' | 'error'
export async function checkAccess(
  api: {
    read: () => Promise<{ granted: boolean; canAskAgain: boolean }>
    request: () => Promise<{ granted: boolean; canAskAgain: boolean }>
    enabled: () => Promise<boolean>
  },
  ask = false,
): Promise<Access> {
  try {
    let p = await api.read()
    if (ask && !p.granted && p.canAskAgain) p = await api.request()
    if (!p.granted) return p.canAskAgain ? 'ask' : 'blocked'
    return (await api.enabled()) ? 'ready' : 'disabled'
  } catch {
    return 'error'
  }
}
export async function navigate(p: Point | null, open: (url: string) => Promise<unknown>) {
  if (!valid(p)) return false
  const dest = p.latitude + ',' + p.longitude
  try {
    await open('google.navigation:q=' + dest)
    return true
  } catch {
    try {
      await open('https://www.google.com/maps/dir/?api=1&destination=' + dest)
      return true
    } catch {
      return false
    }
  }
}
export function reminders(stops: Stop[], now: number) {
  return stops
    .filter((s) => s.status === 'planned' || s.status === 'in_progress')
    .map((s) => ({
      id: 'live-' + s.id,
      name: s.name,
      date: new Date(Date.parse(s.scheduledAt) - 10 * 60000),
    }))
    .filter((r) => +r.date > now)
}
