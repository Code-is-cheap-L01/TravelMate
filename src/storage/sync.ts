import { track, reportFailure } from '../monitoring/metrics'
import { getTodayDateOnly } from '../features/trips/itineraryValidation.ts'
import type { Trip } from '../models'
import type { syncApi } from '../api/sync'
import { ApiError } from '../api/client.ts'
import { pendingChange, type AccountData, type Preferences, type accountRepository, type LocalChange, type Pending } from './account.ts'
import { createStore } from 'zustand/vanilla'

export function preferredTripId(trips: Pick<Trip, 'id' | 'startDate' | 'endDate'>[], today = getTodayDateOnly()) {
  const upcoming = trips.filter(t => t.endDate >= today)
  if (upcoming.length) return upcoming.sort((a, b) => a.startDate.localeCompare(b.startDate))[0].id
  return [...trips].sort((a, b) => b.endDate.localeCompare(a.endDate))[0]?.id ?? null
}

interface State {
  data: AccountData | null
  syncing: boolean
  error: string | null
}

export function createAccountSync(
  repository: ReturnType<typeof accountRepository>,
  api: ReturnType<typeof syncApi>,
  uuid: () => string,
  active: () => boolean,
) {
  const store = createStore<State>(() => ({ data: null, syncing: false, error: null }))
  let writes = Promise.resolve()
  let inFlight: Promise<void> | undefined
  let failures = 0
  let retryAt = 0
  function check() {
    if (!active()) throw new Error('Phiên đã thay đổi.')
  }

  // Serialize local writes, without holding SQLite open across network requests.
  function commit(update: (current: AccountData) => AccountData) {
    const next = writes.then(async () => {
      check()
      const data = store.getState().data
      if (!data) throw new Error('Chưa mở dữ liệu trên máy.')
      const updated = update(data)
      await repository.write(updated)
      if (active()) store.setState({ data: updated })
    })
    writes = next.catch(() => undefined)
    return next
  }

  async function load(interests?: string[]) {
    try {
      const data = await repository.read() ?? {
        deviceId: uuid(), snapshot: null, selectedId: null, outbox: [], syncedAt: null,
      }
      check()
      if (interests?.length && !data.interests) {
        data.interests = interests
        await repository.write(data)
        check()
      }
      store.setState({ data, error: null })
    } catch {
      if (active()) store.setState({ error: 'Không mở được SQLite. Hãy thử lại.' })
    }
  }

  async function exchange() {
    await writes
    check()
    const data = store.getState().data
    if (!data) return
    let batch = data.outbox.filter(row => row.state === 'pending').slice(0, 50)
    if (batch.some(row => row.unsentStatus)) {
      // Persist the boundary before network I/O. An uncertain push must replay unchanged.
      await commit(current => {
        batch = current.outbox.filter(row => row.state === 'pending').slice(0, 50)
        const outbox = current.outbox.map(row => batch.includes(row) && row.unsentStatus
          ? { ...row, unsentStatus: false } : row)
        batch = outbox.filter(row => row.state === 'pending').slice(0, 50)
        return { ...current, outbox }
      })
      check()
    }
    const results = batch.length
      ? (await api.push(data.deviceId, batch.map(row => row.mutation))).results
      : []
    check()
    for (const { mutation } of batch) {
      const match = results.filter(r => r.clientMutationId === mutation.clientMutationId)
      if (match.length !== 1 || match[0].entityId !== mutation.entityId ||
          !['applied', 'duplicate', 'conflict', 'rejected'].includes(match[0].status)) {
        throw new Error('Thiếu xác nhận đồng bộ. Thay đổi vẫn còn trên máy.')
      }
    }
    // Keep IDs until both acknowledgements and the fresh snapshot are durable.
    const snapshot = await api.snapshot()
    check()
    await commit(latest => {
      const outbox = latest.outbox.flatMap((row): Pending[] => {
        if (!batch.includes(row)) return [row]
        const result = results.find(r => r.clientMutationId === row.mutation.clientMutationId)!
        if (result.status === 'applied' || result.status === 'duplicate') return []
        return [{ ...row, state: result.status, serverVersion: result.currentEntity?.version,
          error: result.error?.message ?? 'Máy chủ từ chối thay đổi.' }]
      })
      const created = batch.find(row => row.mutation.entityType === 'trip' && row.mutation.operation === 'create' &&
        snapshot.trips.some(t => t.id === row.mutation.entityId))
      const selectedId = created?.mutation.entityId ??
        (snapshot.trips.some(t => t.id === latest.selectedId) ? latest.selectedId : preferredTripId(snapshot.trips))
      return { ...latest, snapshot, outbox, selectedId, syncedAt: Date.now() }
    })
    if (batch.length) track('sync_completed', { total: batch.length,
      ...Object.fromEntries(['applied', 'duplicate', 'conflict', 'rejected'].map(status =>
        [status, results.filter(r => r.status === status).length])) })
  }

  function sync(force = false): Promise<void> {
    if (inFlight) return inFlight
    if (!active() || !store.getState().data || (!force && Date.now() < retryAt)) return Promise.resolve()
    store.setState({ syncing: true, error: null })
    inFlight = exchange().then(() => {
      failures = retryAt = 0
    }).catch(error => {
      track('sync_failed', { error_type: error instanceof ApiError
        ? (error.status === 0 ? 'network' : error.status === 401 ? 'auth' : 'server') : 'local' })
      if (!(error instanceof ApiError && (error.status === 0 || error.status === 401))) reportFailure('SYNC_FAILED')
      const auth = error instanceof ApiError && error.status === 401
      retryAt = Date.now() + (auth ? 60000 : Math.min(60000, 2000 * 2 ** Math.min(failures++, 5)))
      if (active()) store.setState({ error: auth ? 'Phiên không hợp lệ. Thay đổi vẫn được giữ trên máy.'
        : error instanceof Error ? error.message : 'Không thể đồng bộ.' })
    }).finally(() => {
      inFlight = undefined
      store.setState({ syncing: false })
    })
    return inFlight
  }

  // A websocket event or membership change can arrive during an earlier snapshot.
  let refresh: Promise<void> | undefined
  function refreshSnapshot() {
    if (!inFlight) return sync(true)
    if (!refresh) refresh = inFlight.then(() => {
      refresh = undefined
      return sync(true)
    })
    return refresh
  }

  return {
    store, load, sync, refreshSnapshot,
    preferences: (prefs: Preferences) => commit(data => ({ ...data, ...prefs })),
    select: (selectedId: string) => commit(data => ({ ...data, selectedId })),
    enqueue: (change: LocalChange) => commit(data => {
      const row = pendingChange(change, uuid)
      const prior = data.outbox.find(r => r.mutation.entityId === row.mutation.entityId)
      if (prior?.unsentStatus && row.unsentStatus && prior.state === 'pending') {
        return { ...data, outbox: data.outbox.map(entry => entry === prior ? row : entry) }
      }
      if (prior) {
        throw new Error('Hãy đồng bộ thay đổi trước của mục này.')
      }
      return { ...data, outbox: [...data.outbox, row] }
    }),
    resolve: (id: string, choice: 'discard' | 'retry' | 'overwrite') => commit(data => {
      const row = data.outbox.find(r => r.mutation.clientMutationId === id)
      if (!row || row.state === 'pending') throw new Error('Không còn thay đổi cần xử lý.')
      const outbox = data.outbox.filter(r => r !== row)
      if (choice === 'discard') return { ...data, outbox }
      if (choice === 'overwrite' && (row.state !== 'conflict' || !row.serverVersion)) {
        throw new Error('Không có phiên bản máy chủ để cập nhật.')
      }
      const mutation = choice === 'overwrite'
        ? { ...row.mutation, clientMutationId: uuid(), baseVersion: row.serverVersion! }
        : row.mutation
      return { ...data, outbox: [...outbox, { label: row.label, mutation, state: 'pending' }] }
    }),
  }
}
