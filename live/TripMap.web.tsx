import { useRef, useEffect } from 'react'
import { html, mapData, type MapProps } from './mapData'

export default function TripMap(props: MapProps) {
  const frame = useRef<HTMLIFrameElement>(null)
  const sync = () => frame.current?.contentWindow?.postMessage({ trip: mapData(props) }, '*')
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (
        event.source === frame.current?.contentWindow &&
        props.stops.some((s) => s.id === event.data?.stopId)
      )
        props.onSelect(event.data.stopId)
    }
    window.addEventListener('message', receive)
    sync()
    return () => window.removeEventListener('message', receive)
  }, [props])
  return (
    <iframe
      title="Bản đồ lịch trình"
      ref={frame}
      srcDoc={html}
      onLoad={sync}
      sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
      style={{ width: '100%', height: 330, border: 0 }}
    />
  )
}
