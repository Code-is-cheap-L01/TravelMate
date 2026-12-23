import { read, write } from '../live-trip/device/device'
import { sample } from '../live-trip/model'
import type { ScheduledStop } from '../../models'
import { restoreItinerary } from './restoreItinerary'

// Phase 3 replaces this local reader. Both screens must see the same stop order.
export function readItinerary(): ScheduledStop[] {
  const raw = read('stops')
  return raw ? restoreItinerary(raw) : sample()
}

export function saveItinerary(stops: ScheduledStop[]) {
  write('stops', JSON.stringify(stops))
}
