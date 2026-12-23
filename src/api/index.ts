import Constants from 'expo-constants'
import { createSessionManager } from '../features/auth/session'
import { sessionStorage, uuid } from '../features/auth/storage'
import { createClient } from './client'
import { apiFromClient } from './createApi'

const host = Constants.expoConfig?.hostUri?.replace(/^https?:\/\//, '').split(':')[0] || 'localhost'
function v1(configured: string | undefined, port: number) {
  const root = configured?.trim().replace(/\/+$/, '') || 'http://' + host + ':' + port
  return root.endsWith('/v1') ? root : root + '/v1'
}

export const apiBaseUrl = v1(process.env.EXPO_PUBLIC_API_BASE_URL, 3000)
export const demoBaseUrl = v1(process.env.EXPO_PUBLIC_API_URL, 3001)
export const demoRequest = createClient(demoBaseUrl)
export const sessions = createSessionManager(apiBaseUrl, sessionStorage(apiBaseUrl), uuid)
export const api = apiFromClient(sessions.request)
