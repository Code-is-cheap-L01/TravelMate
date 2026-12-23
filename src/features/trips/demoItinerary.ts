import { read, write } from '../live-trip/device/device'
import { sample } from '../live-trip/model'
import type { ScheduledStop } from '../../models'
import { restoreItinerary } from './restoreItinerary'

// Only the local Đà Lạt demo uses this reader. Signed-in trips use account snapshots.
export function readItinerary(): ScheduledStop[] {
  const raw = read('stops')
  return raw ? restoreItinerary(raw) : sample()
}

export function saveItinerary(stops: ScheduledStop[]) {
  write('stops', JSON.stringify(stops))
}
