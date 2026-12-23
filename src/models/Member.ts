import type { User } from './User'

export interface Member {
  id: string
  tripId: string
  userId: User['id']
  displayName: User['displayName']
  role: 'owner' | 'member'
  status: 'active' | 'inactive'
  joinedAt: string
  leftAt: string | null
  version: number
}
