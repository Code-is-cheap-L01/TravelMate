import { authApi, type Session } from '../../api/auth.ts'
import { ApiError, createClient, type Client } from '../../api/client.ts'
import { useAuthStore } from '../../store/authStore.ts'

export interface SavedSession {
  session: Session
  // Reuse the same idempotency key if a rotation response is lost.
  rotationKey: string
}
export interface SessionStorage {
  read(): Promise<SavedSession | null>
  save(record: SavedSession): Promise<void>
  clear(): Promise<void>
}

const expired = () => new ApiError(401, 'SESSION_EXPIRED', 'Phiên đã hết hạn. Vui lòng đăng nhập lại.')

export function createSessionManager(baseUrl: string, storage: SessionStorage, uuid: () => string) {
  const state = useAuthStore.getState
  const transport = createClient(baseUrl, () => current?.session.accessToken)
  const publicAuth = authApi(transport)
  let current: SavedSession | null = null
  let generation = 0
  let rotating: Promise<void> | undefined
  let startup: Promise<void> | undefined
  let pendingGuest: { name: string; deviceId: string; key: string } | undefined
  let writes = Promise.resolve()

  function serialize(operation: () => Promise<void>) {
    const next = writes.then(operation)
    writes = next.catch(() => undefined)
    return next
  }

  async function commit(record: SavedSession, expected: number) {
    await serialize(async () => {
      if (generation !== expected) throw expired()
      await storage.save(record)
      if (generation !== expected) throw expired()
      current = record
      state().signIn(record.session)
    })
  }

  function logout(isExpired = false) {
    generation++
    rotating = undefined
    pendingGuest = undefined
    return serialize(async () => {
      await storage.clear()
      current = null
      state().signOut(isExpired)
    })
  }

  async function rotate(accessToken: string) {
    if (!current) throw expired()
    if (current.session.accessToken !== accessToken) return
    if (rotating) return rotating
    const record = current
    const expected = generation
    const task = (async () => {
      try {
        if (Date.parse(record.session.refreshExpiresAt) <= Date.now()) throw expired()
        const tokens = await publicAuth.refresh(record.session.refreshToken, record.rotationKey)
        await commit({ session: { ...record.session, ...tokens }, rotationKey: uuid() }, expected)
      } catch (error) {
        if (error instanceof ApiError && error.status === 401 && generation === expected) {
          await logout(true)
          throw expired()
        }
        throw error
      }
    })()
    rotating = task
    try { await task } finally { if (rotating === task) rotating = undefined }
  }

  const request: Client = async <T>(path: string, options?: Parameters<Client>[1]) => {
    if (options?.anonymous || !current) return transport<T>(path, options)
    const expected = generation
    if (Date.parse(current.session.expiresAt) <= Date.now() + 30000) {
      await rotate(current.session.accessToken)
    }
    if (!current || expected !== generation) throw expired()
    const token = current.session.accessToken
    try {
      return await transport<T>(path, options)
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401 || expected !== generation) throw error
      await rotate(token)
      if (expected !== generation) throw expired()
      return transport<T>(path, options)
    }
  }
  const auth = authApi(request)

  async function restore() {
    const expected = generation
    const record = await storage.read()
    if (!record || generation !== expected || current) return
    if (Date.parse(record.session.refreshExpiresAt) <= Date.now()) {
      return logout(true)
    }
    current = record
    state().signIn(record.session)
  }

  async function verify() {
    const expected = generation
    if (!current) return
    // A temporary outage must not delete a valid guest identity.
    const previousName = current.session.user.displayName
    const user = await auth.me()
    if (expected === generation && current && previousName === current.session.user.displayName && user.id === current.session.user.id &&
        user.displayName !== current.session.user.displayName) {
      await commit({ ...current, session: { ...current.session, user } }, expected)
    }
  }

  return {
    request,
    restore: () => startup ??= restore().catch(error => { startup = undefined; throw error }),
    logout,
    async signOut() {
      // Offline sign-out must still remove the local credentials.
      try { if (current) await auth.logout() } catch { /* network unavailable or session expired */ }
      await logout()
    },
    async account(mode: 'register' | 'login' | 'upgrade', email: string, password: string, name?: string) {
      if (mode === 'upgrade' ? !current?.session.user.isGuest : !!current) throw expired()
      const expected = generation
      const session = await auth.account(mode, uuid(), email.trim(), password, name?.trim())
      if (expected !== generation || (current && current.session.user.id !== session.user.id)) throw expired()
      pendingGuest = undefined
      await commit({ session, rotationKey: uuid() }, expected)
    },
    verify,
    async createGuest(displayName: string) {
      const name = displayName.trim()
      if (current) throw new Error('Đã có phiên khách trên thiết bị này.')
      if (!name || name.length > 40) throw new Error('Tên cần có từ 1 đến 40 ký tự.')
      if (pendingGuest?.name !== name) pendingGuest = { name, deviceId: uuid(), key: uuid() }
      const expected = generation
      const attempt = pendingGuest
      const session = await publicAuth.guest(attempt.deviceId, name, attempt.key).catch(async error => {
        // A cold server may outlast the normal timeout. Replay only this keyed guest request.
        if (!(error instanceof ApiError) ||
          (error.code !== 'TIMEOUT' && ![502, 503, 504].includes(error.status))) throw error
        if (error.code !== 'TIMEOUT') await new Promise(resolve => setTimeout(resolve, 1000))
        if (generation !== expected || pendingGuest !== attempt || current) throw expired()
        const retry = authApi(createClient(baseUrl, undefined, 45000))
        return retry.guest(attempt.deviceId, name, attempt.key)
      })
      if (pendingGuest !== attempt || current) throw expired()
      await commit({ session, rotationKey: uuid() }, expected)
      pendingGuest = undefined
    },
    async rename(displayName: string) {
      if (!current) throw expired()
      const expected = generation
      const user = await auth.rename(displayName.trim(), uuid())
      if (!current || expected !== generation || user.id !== current.session.user.id) throw expired()
      await commit({ ...current, session: { ...current.session, user } }, expected)
    },
  }
}
