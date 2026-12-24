import assert from 'node:assert/strict'
import { randomUUID as uuid } from 'node:crypto'
import test from 'node:test'
import { createLiveTestServer } from '../../backend/tests/helpers/test-server.ts'
import { createApi } from '../../src/api/createApi.ts'
import { TripRealtimeClient } from '../../src/api/realtime.ts'
import { pendingChange, type LocalChange } from '../../src/storage/account.ts'
import { buildInviteDeepLink, extractInviteCode } from '../../src/features/trips/itineraryValidation.ts'

test('guest invite, realtime, itinerary edits, reorder and access revocation', { timeout: 25000 }, async () => {
  const server = await createLiveTestServer()
  const base = server.baseUrl + '/v1'
  async function guest(name: string) {
    const session = await createApi(base, () => undefined).auth.guest(uuid(), name, uuid())
    return createApi(base, () => session.accessToken)
  }
  let socket: TripRealtimeClient | undefined
  try {
    const owner = await guest('An')
    const other = await guest('Bình')
    const id = uuid()
    const trip = await owner.trips.create({ id, name: 'Huế', startDate: '2026-12-25', endDate: '2026-12-26', timeZone: 'Asia/Ho_Chi_Minh' }, uuid())
    const revoked = await owner.trips.invite(id, uuid())
    await owner.trips.revoke(id, revoked.id, uuid())
    await assert.rejects(other.trips.accept(revoked.inviteCode, uuid()))
    const { inviteCode } = await owner.trips.invite(id, uuid())
    const member = await other.trips.accept(extractInviteCode(buildInviteDeepLink(inviteCode)), uuid())
    assert.equal(member.tripId, id)
    assert.equal((await other.sync.snapshot()).trips[0].id, id)
    const ready = Promise.withResolvers<void>()
    const changed = Promise.withResolvers<string>()
    const removed = Promise.withResolvers<string>()
    socket = new TripRealtimeClient(base, {
      getTicket: async () => (await other.trips.ticket(uuid())).ticket,
      onConnectionStateChange: state => { if (state === 'connected') ready.resolve() },
      onEntityChanged: event => changed.resolve(event.entityId),
      onAccessRevoked: event => removed.resolve(event.tripId),
    })
    socket.connect(id)
    async function waitFor<T>(promise: Promise<T>) {
      let timer: ReturnType<typeof setTimeout>
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(Error('WebSocket timeout')), 4000)
      })
      try { return await Promise.race([promise, timeout]) } finally { clearTimeout(timer!) }
    }
    await waitFor(ready.promise)
    const push = async (change: LocalChange) => {
      const { mutation } = pendingChange(change, uuid)
      const response = await owner.sync.push(uuid(), [mutation])
      assert.equal(response.results[0].status, 'applied', JSON.stringify(response.results[0]))
      return mutation.entityId
    }
    const data = { name: 'Đại Nội', day: 1, note: 'Cửa chính', location: { latitude: 16.47, longitude: 107.58 },
      scheduledAt: '2026-12-25T09:00:00+07:00', status: 'planned' as const }
    const first = await push({ kind: 'saveStop', tripId: id, data })
    assert.equal(await waitFor(changed.promise), first)
    const second = await push({ kind: 'saveStop', tripId: id, data: { ...data, name: 'Chợ', scheduledAt: null } })
    const initial = (await other.sync.snapshot()).stops.sort((a,b) => a.position - b.position)
    assert.equal(initial.length, 2)
    await owner.trips.reorder(id, 1, initial.reverse(), uuid())
    await assert.rejects(owner.trips.reorder(id, 1, initial, uuid()))
    const stops = (await other.sync.snapshot()).stops.sort((a,b) => a.position - b.position)
    assert.equal(stops[0].id, second)
    await push({ kind: 'deleteStop', stop: stops[0] })
    await push({ kind: 'saveStop', tripId: id, stop: stops[1], data: { ...data, name: 'Hoàng thành' } })
    await push({ kind: 'updateTrip', trip, data: { name: 'Huế mới', startDate: trip.startDate, endDate: trip.endDate, timeZone: trip.timeZone } })
    const snapshot = await other.sync.snapshot()
    assert.equal(snapshot.stops.length, 1)
    assert.equal(snapshot.stops[0].name, 'Hoàng thành')
    assert.equal(snapshot.trips[0].name, 'Huế mới')
    await owner.trips.remove(member, uuid())
    assert.equal(await waitFor(removed.promise), id)
    assert.equal((await other.sync.snapshot()).trips.length, 0)
  } finally {
    socket?.disconnect()
    await server.close()
  }
})
