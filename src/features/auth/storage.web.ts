import type { SessionStorage } from './session'

// The web preview deliberately keeps credentials in memory only.
export const uuid = () => globalThis.crypto.randomUUID()
export function sessionStorage(_baseUrl: string): SessionStorage {
  return {
    async read() { return null },
    async save() {},
    async clear() {},
  }
}
