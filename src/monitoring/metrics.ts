// Assignment 3 monitoring. Only aggregate properties from this allowlist leave the app.
export const schema = {
  monitoring_probe: [],
  expense_form_opened: [],
  expense_saved: ['duration_ms', 'within_10_seconds'],
  expense_save_failed: [],
  live_trip_opened: [],
  stop_changed: ['status'],
  maps_opened: [],
  gps_permission: ['status'],
  api_request_completed: ['operation', 'method', 'status', 'duration_ms', 'success'],
  sync_completed: ['total', 'applied', 'duplicate', 'conflict', 'rejected'],
  sync_failed: ['error_type'],
} as const
export type EventName = keyof typeof schema
type Properties = Record<string, string | number>
export type MonitoringSink = {
  event: (name: EventName, properties: Properties) => Promise<unknown>
  error: (code: string) => unknown
}
let sink: MonitoringSink | undefined
export function setMonitoringSink(value?: MonitoringSink) { sink = value }
export function track(name: EventName, values: Properties = {}) {
  const current = sink
  if (!current || !Object.hasOwn(schema, name)) return
  const clean = Object.fromEntries(Object.entries(values).filter(([key, value]) =>
    (schema[name] as readonly string[]).includes(key) &&
    (typeof value === 'number' ? Number.isFinite(value) : /^[a-z0-9_]{1,50}$/i.test(value))))
  try { void current.event(name, clean).catch(() => {}) } catch { /* Monitoring must never interrupt a task. */ }
}
// Report only fixed error codes, never raw Error messages, URLs or user input.
export function reportFailure(code: 'API_SERVER_ERROR' | 'SYNC_FAILED' | 'EXPENSE_SAVE_FAILED' | 'MONITORING_PROBE') {
  try { void Promise.resolve(sink?.error(code)).catch(() => {}) } catch { /* Optional diagnostics. */ }
}
export function apiOperation(path: string) {
  const parts = path.split('?')[0].split('/').filter(Boolean)
  const known = new Set(['v1', 'trips', 'stops', 'expenses', 'members', 'invites', 'auth', 'guest',
    'refresh', 'logout', 'me', 'sync', 'push', 'snapshot', 'realtime', 'ticket', 'join', 'reorder', 'settlement'])
  return parts.map(part => known.has(part) ? part : 'id').join('_').slice(0,50) || 'root'
}
