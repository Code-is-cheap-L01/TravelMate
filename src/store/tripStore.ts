import { create } from 'zustand'
import { fetchDemoTrip } from '../features/home/api'
import type { DemoTrip } from '../features/home/demoTrip'
import { readItinerary, saveItinerary } from '../features/trips/temporaryItinerary'
import { advance, sample } from '../features/live-trip/model'
import type { ScheduledStop } from '../models'

interface TripState {
  demo: DemoTrip | null
  loading: boolean
  error: string | null
  reload: () => Promise<void>
  stops: ScheduledStop[]
  changeStop: (id: string, status: Exclude<ScheduledStop['status'], 'planned'>) => void
  resetItinerary: () => void
}

// The read-only demo response and the local Phase 3 itinerary have different IDs.
let loadingDemo: Promise<void> | undefined
function persist(stops: ScheduledStop[]) {
  saveItinerary(stops)
  return { stops }
}

export const useTripStore = create<TripState>(set => ({
  demo: null,
  loading: true,
  error: null,
  reload() {
    if (loadingDemo) return loadingDemo
    set({ loading: true, error: null })
    loadingDemo = fetchDemoTrip()
      .then(demo => set({ demo, loading: false }))
      .catch(error => set({ error: error instanceof Error ? error.message : 'Không tải được chuyến đi.', loading: false }))
      .finally(() => { loadingDemo = undefined })
    return loadingDemo
  },
  stops: readItinerary(),
  changeStop: (id, status) => set(state => persist(advance(state.stops, id, status))),
  resetItinerary: () => set(persist(sample())),
}))
