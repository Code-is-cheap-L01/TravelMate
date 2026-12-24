import { useCallback, useEffect, useRef, useState } from 'react'
import { WebView } from 'react-native-webview'
import { Linking } from 'react-native'
import { Button } from '../../../shared/Primitives'
import { valid } from '../model'
import { html, mapData, type MapProps } from './mapData'

// Use a dedicated origin for the bundled document, isolated from the account API.
const baseUrl = 'https://travelmate.invalid/'
const source = { html, baseUrl }
export default function TripMap(props: MapProps) {
  const ref = useRef<WebView<object>>(null)
  const [attempt, setAttempt] = useState(0)
  const [failed, setFailed] = useState(false)
  const ready = useRef(false)
  const data = JSON.stringify(mapData(props))
  const sync = useCallback(() => {
    if (ready.current) ref.current?.injectJavaScript('window.updateTrip(' + data + ');true;')
  }, [data])
  useEffect(sync, [sync])
  useEffect(() => {
    const timer = setTimeout(() => { if (!ready.current) setFailed(true) }, 12000)
    return () => clearTimeout(timer)
  }, [attempt])
  if (failed) return <Button label="Tải lại bản đồ" onPress={() => {
    ready.current = false
    setFailed(false)
    setAttempt(n => n + 1)
  }} />
  return <WebView<object>
    key={attempt}
    ref={ref}
    source={source}
    style={{ flex: 1 }}
    nestedScrollEnabled
    scrollEnabled={false}
    javaScriptEnabled
    cacheEnabled
    applicationNameForUserAgent="TravelMate/1.0 (com.codeischeap.travelmate)"
    originWhitelist={['*']}
    onShouldStartLoadWithRequest={({ url }) => {
      if (url === 'https://www.openstreetmap.org/copyright') void Linking.openURL(url).catch(() => {})
      return url === baseUrl || url === 'about:blank' || url.startsWith('data:text/html')
    }}
    onError={() => setFailed(true)}
    onRenderProcessGone={() => setFailed(true)}
    onContentProcessDidTerminate={() => setFailed(true)}
    onLoad={sync}
    onMessage={({ nativeEvent: { data: message } }) => {
      if (message === 'map-ready') {
        ready.current = true
        sync()
      } else if (props.onPick && message.startsWith('{')) {
        try {
          const point = JSON.parse(message)
          if (point && valid(point)) props.onPick(point)
        } catch { /* Ignore malformed WebView events. */ }
      } else if (props.stops.some(s => s.id === message)) props.onSelect?.(message)
    }}
  />
}
