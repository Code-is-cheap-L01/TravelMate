import { read } from '../live-trip/device/device'
import { sample, type Stop } from '../live-trip/model'

// Phase 3 replaces this local reader. Both screens must see the same stop order.
export function readItinerary(): Stop[] {
  const raw = read('stops')
  return raw ? JSON.parse(raw) : sample()
}
