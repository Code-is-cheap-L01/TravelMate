import type { User } from '../models'
import type { Client } from './client'

export type Tokens = {
  accessToken: string
  refreshToken: string
  tokenType: 'Bearer'
  expiresAt: string
  refreshExpiresAt: string
}
export type Session = Tokens & { user: Omit<User, 'createdAt'> }

export function authApi(request: Client) {
  return {
    guest: (deviceId: string, displayName: string, key: string) =>
      request<Session>('/auth/guest', { method: 'POST', anonymous: true, key, body: { deviceId, displayName } }),
    refresh: (refreshToken: string, key: string) =>
      request<Tokens>('/auth/refresh', { method: 'POST', anonymous: true, key, body: { refreshToken } }),
    me: () => request<User>('/me'),
    rename: (displayName: string, key: string) =>
      request<User>('/me', { method: 'PATCH', key, body: { displayName } }),
  }
}
