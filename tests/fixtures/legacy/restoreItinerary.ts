import type { ScheduledStop } from '../../../src/models'
import { DEMO_TRIP_ID } from './demoTrip.ts'

// Previous versions only stored one local itinerary, without tripId.
// Preserve createdAt because it also identifies the existing expense links.
export function restoreItinerary(raw: string): ScheduledStop[] {
  const stops: ScheduledStop[] = JSON.parse(raw)
  return stops.map(stop => ({ ...stop, tripId: stop.tripId ?? DEMO_TRIP_ID }))
}
