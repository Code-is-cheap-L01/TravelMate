import LiveTrip from './live/LiveTrip'
import { SafeAreaProvider } from 'react-native-safe-area-context'

export default function App() {
  return (
    <SafeAreaProvider>
      <LiveTrip />
    </SafeAreaProvider>
  )
}
