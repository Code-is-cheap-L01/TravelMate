import { valid, type Point, type Stop } from '../model'
export type MapProps = {
  stops: Stop[]
  position: Point | null
  targetId?: string
  path?: number[][]
  onSelect: (id: string) => void
}
export const { html } = require('./map.generated.json') as { html: string }
export function mapData({ stops, targetId, position, path }: MapProps) {
  return {
    path,
    points: stops.flatMap((s) =>
      valid(s.location)
        ? [
            {
              id: s.id,
              name: s.name,
              status: s.status,
              position: s.position,
              active: s.id === targetId,
              lat: s.location.latitude,
              lng: s.location.longitude,
            },
          ]
        : [],
    ),
    position: valid(position) ? [position.latitude, position.longitude] : null,
  }
}
