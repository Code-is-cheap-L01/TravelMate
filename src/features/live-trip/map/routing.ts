import { valid, type Stop } from '../model.ts'

export type RoadRoute = { key: string; distance: number; duration: number; path: number[][] }

export function itinerary(stops: Stop[]) {
  const points = stops
    .filter((s) => s.status !== 'skipped')
    .flatMap((s) => (valid(s.location) ? [s.location] : []))
  if (points.length < 2) return null
  const google = points.map((p) => p.latitude + ',' + p.longitude)
  const via = google.slice(1, -1)
  const url =
    'https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=' +
    encodeURIComponent(google[0]) +
    '&destination=' +
    encodeURIComponent(google[google.length - 1]) +
    (via.length ? '&waypoints=' + encodeURIComponent(via.join('|')) : '')
  return { key: points.map((p) => p.longitude + ',' + p.latitude).join(';'), url }
}
export function parseRoute(key: string, response: unknown): RoadRoute {
  const data = response as {
    code?: string
    routes?: { distance: number; duration: number; geometry?: { coordinates?: number[][] } }[]
  }
  const r = data?.routes?.[0]
  const coords = r?.geometry?.coordinates
  if (
    data?.code !== 'Ok' ||
    !r ||
    !Number.isFinite(r.distance) ||
    r.distance < 0 ||
    !Number.isFinite(r.duration) ||
    r.duration < 0 ||
    !Array.isArray(coords) ||
    coords.length < 2 ||
    !coords.every((c) => Array.isArray(c) && valid({ latitude: c[1], longitude: c[0] }))
  )
    throw Error('Invalid route')
  return {
    key,
    distance: r.distance,
    duration: r.duration,
    path: coords.map(([lng, lat]) => [lat, lng]),
  }
}
