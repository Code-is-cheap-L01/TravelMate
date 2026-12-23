import type { Member } from './Member'

export interface Trip {
  id: string
  name: string
  /** Calendar dates in the trip's time zone, not UTC timestamps. */
  startDate: string
  endDate: string
  timeZone: string
  ownerMemberId: Member['id']
  version: number
  createdAt: string
  updatedAt: string
}
