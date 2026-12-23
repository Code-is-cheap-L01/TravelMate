import * as SecureStore from 'expo-secure-store'
import * as Crypto from 'expo-crypto'
import type { SessionStorage } from './session'

export const uuid = Crypto.randomUUID

export function sessionStorage(baseUrl: string): SessionStorage {
  const key = Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, baseUrl)
    .then(hash => 'travelmate.session.' + hash)
  return {
    async read() {
      const saved = await SecureStore.getItemAsync(await key)
      return saved ? JSON.parse(saved) : null
    },
    async save(record) {
      await SecureStore.setItemAsync(await key, JSON.stringify(record), {
        keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      })
    },
    async clear() {
      await SecureStore.deleteItemAsync(await key)
    },
  }
}
