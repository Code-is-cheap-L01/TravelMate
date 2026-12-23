import type { Trip } from './Trip'

export interface Point {
  latitude: number
  longitude: number
}

export type StopStatus = 'planned' | 'in_progress' | 'completed' | 'skipped'

export interface Stop {
  id: string
  tripId: Trip['id']
  day: number
  position: number
  name: string
  note: string
  scheduledAt: string | null
  location: Point | null
  status: StopStatus
  version: number
  createdAt: string
  updatedAt: string
}

export type ScheduledStop = Stop & { scheduledAt: string }
