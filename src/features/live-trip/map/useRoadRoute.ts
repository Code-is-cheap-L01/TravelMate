import { useEffect, useState } from 'react'
import sampleRoute from './dalat-route.json'
import { parseRoute, type RoadRoute } from './routing'

// Reuse the sample route. Only changed stop coordinates need a routing request.
const cache = new Map<string, RoadRoute>([[sampleRoute.key, sampleRoute]])
let lastRequest = 0
export function useRoadRoute(key?: string) {
  const [version, reload] = useState(0)
  const [failed, setFailed] = useState<string>()
  const [result, setResult] = useState<RoadRoute>()
  useEffect(() => {
    if (!key || cache.has(key)) return
    let active = true
    setFailed(undefined)
    const controller = new AbortController()
    const timer = setTimeout(
      async () => {
        lastRequest = Date.now()
        const timeout = setTimeout(() => controller.abort(), 12000)
        try {
          const response = await fetch(
            'https://router.project-osrm.org/route/v1/driving/' +
              key +
              '?overview=full&geometries=geojson&steps=false',
            { signal: controller.signal },
          )
          if (!response.ok) throw Error('Routing unavailable')
          const route = parseRoute(key, await response.json())
          if (active) {
            cache.set(key, route)
            setResult(route)
          }
        } catch {
          if (active) setFailed(key)
        } finally {
          clearTimeout(timeout)
        }
      },
      Math.max(250, 1100 - (Date.now() - lastRequest)),
    )
    return () => {
      active = false
      clearTimeout(timer)
      controller.abort()
    }
  }, [key, version])
  return {
    route: key ? (cache.get(key) ?? (result?.key === key ? result : undefined)) : undefined,
    error: !!key && failed === key,
    retry: () => reload((v) => v + 1),
  }
}
