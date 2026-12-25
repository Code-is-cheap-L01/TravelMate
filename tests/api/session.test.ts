import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createLiveTestServer } from '../../backend/tests/helpers/test-server.ts'
import { createSessionManager, type SavedSession, type SessionStorage } from '../../src/features/auth/session.ts'
import { useAuthStore } from '../../src/store/authStore.ts'
import { ApiError } from '../../src/api/client.ts'

test('guest creation retries a timeout once with the original device and idempotency key', async t => {
  const storage = memoryStorage()
  const manager = createSessionManager('http://localhost/v1', storage, randomUUID)
  const attempts: RequestInit[] = []
  t.mock.method(globalThis, 'fetch', async (_url: string, options: RequestInit) => {
    attempts.push(options)
    if (attempts.length === 1) throw new ApiError(0, 'TIMEOUT', 'slow')
    return Response.json({ user: { id: 'guest', displayName: 'An', isGuest: true } })
  })
  try {
    await manager.createGuest('An')
    assert.equal(attempts.length, 2)
    assert.equal(attempts[0].body, attempts[1].body)
    const keys = attempts.map(a => new Headers(a.headers).get('Idempotency-Key'))
    assert.ok(keys[0])
    assert.equal(keys[0], keys[1])
    assert.equal((await storage.read())?.session.user.id, 'guest')
  } finally { await manager.logout() }
})

test('guest retry stops after two failures and never retries client errors', async t => {
  for (const status of [503, 400]) {
    const storage = memoryStorage()
    const manager = createSessionManager('http://localhost/v1', storage, randomUUID)
    const mock = t.mock.method(globalThis, 'fetch', async () => Response.json({}, { status }))
    await assert.rejects(manager.createGuest('An'), { status })
    assert.equal(mock.mock.callCount(), status === 503 ? 2 : 1)
    assert.equal(await storage.read(), null)
    mock.mock.restore()
  }
})

function memoryStorage() {
  const vault = new Map<string, SavedSession>()
  const storage: SessionStorage = {
    read: async () => structuredClone(vault.get('session') ?? null),
    save: async value => { vault.set('session', structuredClone(value)) },
    clear: async () => { vault.clear() },
  }
  return storage
}

test('guest survives restart, renews once for concurrent calls, handles 401 and logs out', async () => {
  const server = await createLiveTestServer()
  const storage = memoryStorage()
  const start = () => createSessionManager(server.baseUrl + '/v1', storage, randomUUID)
  const user = () => useAuthStore.getState().session?.user
  try {
    const first = start()
    await first.restore()
    await assert.rejects(first.createGuest('   '))
    await first.createGuest('  An  ')
    assert.equal(user()?.displayName, 'An')
    await first.rename('Minh')
    const record = (await storage.read())!
    assert.equal(record.session.user.displayName, 'Minh')
    record.session.expiresAt = new Date(0).toISOString()
    await storage.save(record)
    useAuthStore.getState().signOut()
    const restored = start()
    await restored.restore()
    assert.equal(user()?.id, record.session.user.id)
    await Promise.all([restored.verify(), restored.verify(), restored.verify()])
    const refreshed = (await storage.read())!
    assert.ok(refreshed.rotationKey !== record.rotationKey)
    assert.ok(refreshed.session.refreshToken !== record.session.refreshToken)

    // Force a 401 while the client's expiry time still says the access token is valid.
    refreshed.session.accessToken = 'expired-test-token'
    await storage.save(refreshed)
    const retry = start()
    await retry.restore()
    await retry.rename('Bình')
    assert.equal(user()?.displayName, 'Bình')
    await retry.logout()
    assert.equal(await storage.read(), null)
    assert.equal(user(), undefined)
  } finally {
    useAuthStore.getState().signOut()
    await server.close()
  }
})

test('offline refresh keeps identity and retries the same rotation key; rejected refresh clears it', async t => {
  const storage = memoryStorage()
  const key = randomUUID()
  await storage.save({
    rotationKey: key,
    session: {
      user: { id: '1', displayName: 'An', isGuest: true },
      expiresAt: new Date(0).toISOString(), refreshExpiresAt: new Date(Date.now() + 60000).toISOString(),
      accessToken: 'old', refreshToken: 'refresh', tokenType: 'Bearer',
    },
  })
  const manager = createSessionManager('http://localhost/v1', storage, randomUUID)
  await manager.restore()
  const keys: string[] = []
  t.mock.method(globalThis, 'fetch', async (_url: string, options: RequestInit) => {
    keys.push(new Headers(options.headers).get('Idempotency-Key')!)
    if (keys.length === 1) throw new Error('offline')
    return Response.json({ error: { code: 'UNAUTHORIZED' } }, { status: 401 })
  })
  await assert.rejects(manager.verify(), { code: 'NETWORK_ERROR' })
  assert.ok(await storage.read())
  await assert.rejects(manager.verify(), { code: 'SESSION_EXPIRED' })
  assert.deepEqual(keys, [key, key])
  assert.equal(await storage.read(), null)
  assert.equal(useAuthStore.getState().session, null)
})

test('a late refresh cannot restore a signed-out session', async t => {
  const storage = memoryStorage()
  const session = {
    user: { id: 'id', displayName: 'An', isGuest: true },
    expiresAt: new Date(0).toISOString(), refreshExpiresAt: new Date(Date.now() + 60000).toISOString(),
    accessToken: 'old', refreshToken: 'first', tokenType: 'Bearer' as const,
  }
  await storage.save({ session, rotationKey: randomUUID() })
  const manager = createSessionManager('http://localhost/v1', storage, randomUUID)
  await manager.restore()
  const response = Promise.withResolvers<Response>()
  t.mock.method(globalThis, 'fetch', () => response.promise)
  const verification = manager.verify()
  await manager.logout()
  response.resolve(Response.json({ ...session, accessToken: 'new', refreshToken: 'second' }))
  await assert.rejects(verification, { code: 'SESSION_EXPIRED' })
  assert.equal(await storage.read(), null)
  assert.equal(useAuthStore.getState().session, null)
})

test('email registration, independent logins, upgrade and revocation preserve identity', async () => {
  const server = await createLiveTestServer()
  const start = () => createSessionManager(server.baseUrl + '/v1', memoryStorage(), randomUUID)
  const pass = randomUUID()
  const email = 'account@example.org'
  try {
    const a = start()
    await a.account('register', email, pass, 'An')
    const first = await a.request<{id: string; isGuest: boolean}>('/me')
    assert.equal(first.isGuest, false)
    const token = useAuthStore.getState().session!.accessToken
    const b = start()
    await assert.rejects(b.account('register', email.toUpperCase(), pass, 'Other'), {status:409})
    await assert.rejects(b.account('login', email, randomUUID()), {status:401})
    await b.account('login', email.toUpperCase(), pass)
    assert.deepEqual(await b.request('/me'), first)
    await a.signOut()
    const denied = await fetch(server.baseUrl + '/v1/me', {headers:{Authorization: 'Bearer ' + token}})
    assert.equal(denied.status, 401)
    assert.deepEqual(await b.request('/me'), first)
    await b.signOut()
    const guest = start()
    await guest.createGuest('Guest')
    const id = useAuthStore.getState().session!.user.id
    await assert.rejects(guest.account('upgrade', email, pass, 'Guest'), {status:409})
    assert.equal((await guest.request<{isGuest:boolean}>('/me')).isGuest, true)
    await guest.account('upgrade', 'guest@example.org', pass, 'Guest')
    await guest.signOut()
    await guest.account('login', 'guest@example.org', pass)
    assert.equal(useAuthStore.getState().session!.user.id, id)
    assert.equal(useAuthStore.getState().session!.user.isGuest, false)
    await guest.signOut()
  } finally {
    await server.close()
  }
})
