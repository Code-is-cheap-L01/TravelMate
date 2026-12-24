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

const configured = process.env.EXPO_PUBLIC_API_BASE_URL?.trim()
// A local development .env must not send standalone builds to localhost or a LAN host.
const releaseUrl = configured?.startsWith('https://') ? configured : Constants.expoConfig?.extra?.apiBaseUrl
if (!__DEV__ && !releaseUrl?.startsWith('https://')) throw new Error('Missing HTTPS API URL')
export const apiBaseUrl = v1(__DEV__ ? configured : releaseUrl, 3000)
export const sessions = createSessionManager(apiBaseUrl, sessionStorage(apiBaseUrl), uuid)
export const api = apiFromClient(sessions.request)
