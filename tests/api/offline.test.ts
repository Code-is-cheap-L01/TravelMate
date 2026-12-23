import { accountView } from '../../src/features/trips/accountView.ts'
import assert from 'node:assert/strict'
import { randomUUID as uuid } from 'node:crypto'
import { mkdtempSync, unlinkSync, rmdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { createLiveTestServer } from '../../backend/tests/helpers/test-server.ts'
import { createApi } from '../../src/api/createApi.ts'
import { accountRepository, type Sqlite } from '../../src/storage/account.ts'
import { createAccountSync, preferredTripId } from '../../src/storage/sync.ts'

test('default trip follows active dates, then the closest upcoming or latest finished trip', () => {
  const trips = ['12', '02', '09'].map(id => ({ id, startDate: '2026-12-' + id, endDate: '2026-12-' + id }))
  assert.equal(preferredTripId(trips, '2026-12-09'), '09')
  assert.equal(preferredTripId(trips, '2026-12-04'), '09')
  assert.equal(preferredTripId(trips, '2026-12-20'), '12')
  assert.equal(preferredTripId([]), null)
})

function sqlite(db: DatabaseSync): Sqlite {
  return {
    async execAsync(sql) { db.exec(sql) },
    async getFirstAsync<T>(sql: string, ...args: string[]) { return db.prepare(sql).get(...args) as T ?? null },
    async runAsync(sql, ...args) { return db.prepare(sql).run(...args) },
  }
}

test('SQLite restart, lost acknowledgement, duplicate replay and concurrent expense edits', async () => {
  const server = await createLiveTestServer()
  const dir = mkdtempSync(join(tmpdir(), 'tm-sync-'))
  const file = join(dir, 'cache.sqlite')
  let db = new DatabaseSync(file)
  try {
    let token: string | undefined
    const api = createApi(server.baseUrl + '/v1', () => token)
    const user = await api.auth.guest(uuid(), 'An', uuid())
    token = user.accessToken
    const scope = server.baseUrl + ':' + user.user.id
    const repo = () => accountRepository(sqlite(db), scope)
    const open = () => createAccountSync(repo(), api.sync, uuid, () => true)
    let engine = open()
    const read = () => engine.store.getState().data!
    await engine.load()
    await engine.enqueue({kind: 'trip', data: {
      name: 'Đà Lạt', startDate: '2026-12-20', endDate: '2026-12-22', timeZone: 'Asia/Ho_Chi_Minh',
    }})
    await engine.sync()
    const trip = read().snapshot!.trips[0]
    await engine.enqueue({ kind: 'stop', tripId: trip.id, day: 1, name: 'Hồ Xuân Hương' })
    await engine.sync()
    const stop = read().snapshot!.stops[0]
    await engine.enqueue({ kind: 'status', stop, status: 'in_progress' })
    await engine.enqueue({ kind: 'status', stop, status: 'completed' })
    assert.equal(read().outbox.length, 1)
    await engine.enqueue({ kind: 'expense', data: {
      tripId: trip.id, title: 'Lunch', amountVnd: 50000, payerMemberId: trip.ownerMemberId, stopId: stop.id,
    }, memberIds: [trip.ownerMemberId] })
    await engine.preferences({ interests: ['food'], alerts: true })
    const view = () => accountView(read(), user.user.id)
    assert.equal(view().total, 50000)
    assert.equal(view().finished, 1)
    assert.equal(view().unsettled, true)
    const checkpoint = read()
    db.close()
    db = new DatabaseSync(file)
    assert.equal(await accountRepository(sqlite(db), 'another-account').read(), null)
    engine = createAccountSync(repo(), {
      ...api.sync, snapshot: async () => { throw Error('offline after push') },
    }, uuid, () => true)
    await engine.load()
    assert.deepEqual(read(), checkpoint)
    assert.deepEqual(read().interests, ['food'])
    assert.equal(read().alerts, true)
    await engine.sync()
    assert.equal(read().outbox.length, 2)
    await assert.rejects(engine.enqueue({ kind: 'status', stop, status: 'skipped' }))
    assert.equal((await api.expenses.list(trip.id)).items.length, 1)
    engine = open()
    await engine.load()
    await Promise.all([engine.sync(), engine.sync()])
    assert.equal(read().outbox.length, 0)
    assert.equal(read().snapshot!.stops[0].status, 'completed')
    assert.equal(read().snapshot!.expenses.length, 1)
    const expense = read().snapshot!.expenses[0]
    assert.equal(expense.allocations[0].amountVnd, 50000)
    await engine.enqueue({kind: 'edit', expense, amountVnd: 60000})
    assert.equal(view().ledger[0].allocations[0].amountVnd, 60000)
    await api.expenses.update(expense, {amountVnd: 70000}, uuid())
    await engine.sync()
    const conflict = read().outbox[0]
    assert.equal(conflict.state, 'conflict')
    assert.equal(read().snapshot!.expenses[0].amountVnd, 70000)
    await engine.resolve(conflict.mutation.clientMutationId, 'overwrite')
    assert.notEqual(read().outbox[0].mutation.clientMutationId, conflict.mutation.clientMutationId)
    await engine.sync()
    assert.equal(read().outbox.length, 0)
    assert.equal(read().snapshot!.expenses[0].amountVnd, 60000)
    await engine.enqueue({ kind: 'deleteExpense', expense: read().snapshot!.expenses[0] })
    assert.equal(view().total, 0)
    assert.equal(view().unsettled, true)
    await engine.sync()
    assert.equal(read().snapshot!.expenses.length, 0)
    assert.equal(view().unsettled, false)
    await engine.enqueue({kind: 'stop', tripId: trip.id, day: 100, name: 'Invalid day'})
    await engine.sync()
    assert.equal(read().outbox[0].state, 'rejected')
    await engine.resolve(read().outbox[0].mutation.clientMutationId, 'discard')
    assert.equal(read().outbox.length, 0)
  } finally {
    db.close()
    unlinkSync(file)
    rmdirSync(dir)
    await server.close()
  }
})

test('unconfirmed changes stay local; account switch prevents another push', async () => {
  const db = new DatabaseSync(':memory:')
  try {
    let active = true
    const repo = accountRepository(sqlite(db), 'local')
    let sent = 0
    const remote = {
      push: async () => { sent++; return { results: [], changesCursor: '' } },
      snapshot: async () => { throw Error('no snapshot') },
      changes: async () => { throw Error('no changes') },
    }
    const engine = createAccountSync(repo, remote, uuid, () => active)
    await engine.load()
    const change = {kind: 'stop' as const, tripId: uuid(), day: 1, name: 'Example'}
    await engine.enqueue(change)
    await engine.sync()
    assert.equal((await repo.read())?.outbox.length, 1)
    assert.ok(engine.store.getState().error)
    active = false
    await engine.sync(true)
    assert.equal(sent, 1)
    await assert.rejects(engine.enqueue(change))
    active = true
    db.exec('PRAGMA query_only=ON')
    await assert.rejects(engine.enqueue(change))
    assert.equal(engine.store.getState().data?.outbox.length, 1)
  } finally { db.close() }
})

test('sync preserves new changes written while a snapshot is in flight', async () => {
  const db = new DatabaseSync(':memory:')
  try {
    const repo = accountRepository(sqlite(db), 'local')
    let resume!: () => void
    let signal!: () => void
    const paused = new Promise<void>(resolve => { resume = resolve })
    const started = new Promise<void>(resolve => { signal = resolve })
    const engine = createAccountSync(repo, {
      push: async (_, mutations) => ({
        results: mutations.map(({ entityId, clientMutationId }) => ({
          entityId, clientMutationId, status: 'applied' as const,
        })), changesCursor: '1',
      }),
      snapshot: async () => {
        signal()
        await paused
        return { snapshotId: uuid(), trips: [], members: [], stops: [], expenses: [],
          changesCursor: '1', nextCursor: null }
      },
      changes: async () => { throw Error('unused') },
    }, uuid, () => true)
    await engine.load()
    const change = { kind: 'stop' as const, tripId: uuid(), day: 1, name: 'First' }
    await engine.enqueue(change)
    const syncing = engine.sync()
    await started
    await engine.enqueue({ ...change, name: 'Second' })
    assert.equal(engine.sync(true), syncing)
    resume()
    await syncing
    assert.deepEqual((await repo.read())?.outbox.map(row => row.label), ['Second'])
    await engine.sync()
    assert.deepEqual((await repo.read())?.outbox, [])
  } finally { db.close() }
})
