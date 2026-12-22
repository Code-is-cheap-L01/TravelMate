import { useRef, useEffect } from 'react'
import { WebView } from 'react-native-webview'
import { Linking } from 'react-native'
import { html, mapData, type MapProps } from './mapData'

const source = { html }
export default function TripMap(props: MapProps) {
  const ref = useRef<WebView<object>>(null)
  const data = JSON.stringify(mapData(props))
  const sync = () => ref.current?.injectJavaScript('window.updateTrip?.(' + data + ');true;')
  useEffect(() => {
    sync()
  }, [data])
  return (
    <WebView<object>
      ref={ref}
      source={source}
      style={{ flex: 1 }}
      nestedScrollEnabled
      scrollEnabled={false}
      applicationNameForUserAgent="TravelMate/1.0 (com.travelmate.live)"
      originWhitelist={['*']}
      onShouldStartLoadWithRequest={({ url }) => {
        if (url === 'https://www.openstreetmap.org/copyright')
          void Linking.openURL(url).catch(() => {})
        return url === 'about:blank' || url.startsWith('data:text/html')
      }}
      onLoad={sync}
      onMessage={({ nativeEvent: { data: id } }) => {
        if (props.stops.some((s) => s.id === id)) props.onSelect(id)
      }}
    />
  )
}
