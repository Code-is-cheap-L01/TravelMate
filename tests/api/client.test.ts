import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID as uuid } from 'node:crypto'
import { createLiveTestServer } from '../../backend/tests/helpers/test-server.ts'
import { createApi } from '../../src/api/createApi.ts'
import { ApiError, createClient } from '../../src/api/client.ts'
import { useAuthStore } from '../../src/store/authStore.ts'

test('v1 client works with a temporary backend and in-memory session', async () => {
  const server = await createLiveTestServer()
  const auth = useAuthStore.getState()
  const api = createApi(server.baseUrl + '/v1', () => useAuthStore.getState().session?.accessToken)
  try {
    await assert.rejects(api.auth.me(), (e: unknown) => e instanceof ApiError && e.status === 401)
    const deviceId = uuid()
    const session = await api.auth.guest(deviceId, 'An', uuid())
    auth.signIn(session)
    assert.equal((await api.auth.me()).id, session.user.id)
    const next = await api.auth.refresh(session.refreshToken, uuid())
    auth.updateTokens(session.refreshToken, next)
    assert.equal((await api.auth.rename('Bình', uuid())).displayName, 'Bình')
    const trip = await api.trips.create({
      id: uuid(), name: 'Đà Lạt', startDate: '2026-12-20', endDate: '2026-12-22', timeZone: 'Asia/Ho_Chi_Minh',
    }, uuid())
    assert.equal((await api.trips.list({ limit: 1 })).items[0].id, trip.id)
    assert.equal((await api.trips.get(trip.id)).id, trip.id)
    assert.equal((await api.trips.members(trip.id)).items[0].role, 'owner')
    assert.deepEqual((await api.trips.stops(trip.id)).items, [])
    const input = {
      id: uuid(), title: 'Lunch', amountVnd: 10001, stopId: null, occurredAt: '2026-12-20T12:00:00+07:00',
      payerMemberId: trip.ownerMemberId, split: { mode: 'equal' as const, memberIds: [trip.ownerMemberId] },
    }
    const key = uuid()
    const expense = await api.expenses.create(trip.id, input, key)
    assert.equal((await api.expenses.create(trip.id, input, key)).id, expense.id)
    assert.equal((await api.expenses.list(trip.id)).items.length, 1)
    assert.equal((await api.expenses.get(trip.id, expense.id)).amountVnd, 10001)
    const updated = await api.expenses.update(expense, { amountVnd: 25000 }, uuid())
    assert.equal(updated.allocations[0].amountVnd, 25000)
    assert.equal((await api.sync.snapshot()).expenses[0].id, expense.id)
    assert.ok((await api.sync.changes()).changes.length > 0)
    assert.deepEqual((await api.sync.push(deviceId, [])).results, [])
    await api.expenses.remove(updated, uuid())
    assert.deepEqual((await api.expenses.list(trip.id)).items, [])
    auth.signOut()
    auth.updateTokens(next.refreshToken, next)
    assert.equal(useAuthStore.getState().session, null)
    await assert.rejects(api.trips.list(), (e: unknown) => e instanceof ApiError && e.status === 401)
  } finally {
    auth.signOut()
    await server.close()
  }
})

test('temporary gateway failures show a retry message without resubmitting a write', async t => {
  for (const status of [502, 503, 504]) {
    const mock = t.mock.method(globalThis, 'fetch', async () => new Response('<html>', { status }))
    await assert.rejects(createClient('http://localhost')('/auth/register', { method: 'POST' }),
      { status, code: 'SERVICE_UNAVAILABLE', message: /thử lại/ })
    assert.equal(mock.mock.callCount(), 1)
    mock.mock.restore()
  }
})

test('timeout and invalid JSON are distinct failures', async t => {
  t.mock.method(globalThis, 'fetch', (_url: string, options: RequestInit) =>
    new Promise((_, reject) => options.signal?.addEventListener('abort', () => reject(new Error('aborted')))))
  const request = createClient('http://localhost', undefined, 10)
  await assert.rejects(request('/demo'), { code: 'TIMEOUT' })
  t.mock.restoreAll()
  t.mock.method(globalThis, 'fetch', async () => new Response('<html>'))
  await assert.rejects(request('/demo'), { code: 'INVALID_RESPONSE' })
})
