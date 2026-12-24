import * as SecureStore from 'expo-secure-store'
import { Platform } from 'react-native'
import type { Bank } from './BankForm'

export async function loadBank(userId: string): Promise<Bank | undefined> {
  if (Platform.OS === 'web') return
  const value = await SecureStore.getItemAsync('travelmate.bank.' + userId)
  return value ? JSON.parse(value) : undefined
}

export async function saveBank(userId: string, bank?: Bank) {
  if (Platform.OS === 'web') return
  const key = 'travelmate.bank.' + userId
  if (!bank) return SecureStore.deleteItemAsync(key)
  await SecureStore.setItemAsync(key, JSON.stringify(bank), {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  })
}
