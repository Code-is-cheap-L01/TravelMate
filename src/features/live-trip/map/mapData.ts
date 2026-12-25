import { valid, type Point, type Stop } from '../model'
export type MapProps = {
  stops: Stop[]
  position: Point | null
  targetId?: string
  path?: number[][]
  onSelect?: (id: string) => void
  onPick?: (point: Point) => void
  pin?: Point | null
}
export const { html } = require('./map.generated.json') as { html: string }
export function mapData({ stops, targetId, position, path, pin, onPick }: MapProps) {
  return {
    path,
    picking: !!onPick,
    pin: pin && valid(pin) ? [pin.latitude, pin.longitude] : null,
    points: stops.flatMap((s, index) =>
      valid(s.location)
        ? [
            {
              id: s.id,
              name: s.name,
              status: s.status,
              position: index + 1,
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
