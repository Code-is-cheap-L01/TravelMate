import { useRef, useEffect } from 'react'
import { valid } from '../model'
import { html, mapData, type MapProps } from './mapData'

export default function TripMap(props: MapProps) {
  const frame = useRef<HTMLIFrameElement>(null)
  const sync = () => frame.current?.contentWindow?.postMessage({ trip: mapData(props) }, '*')
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow) return
      const { point, stopId } = event.data ?? {}
      if (point && valid(point)) props.onPick?.(point)
      if (props.stops.some(s => s.id === stopId)) props.onSelect?.(stopId)
    }
    window.addEventListener('message', receive)
    sync()
    return () => window.removeEventListener('message', receive)
  }, [props])
  return (
    <iframe
      title={props.onPick ? 'Chọn vị trí' : 'Bản đồ lịch trình'}
      ref={frame}
      srcDoc={html}
      onLoad={sync}
      sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
      style={{ width: '100%', height: 330, border: 0 }}
    />
  )
}
