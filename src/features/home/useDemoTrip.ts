import { useEffect } from 'react'
import { useTripStore } from '../../store/tripStore'

export function useDemoTrip() {
  const data = useTripStore(state => state.demo)
  const loading = useTripStore(state => state.loading)
  const error = useTripStore(state => state.error)
  const reload = useTripStore(state => state.reload)
  useEffect(() => { void reload() }, [reload])
  return { data, loading, error, reload }
}
