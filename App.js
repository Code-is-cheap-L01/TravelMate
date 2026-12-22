import TravelMate from './src/App'
import { SafeAreaProvider } from 'react-native-safe-area-context'

export default function App() {
  return (
    <SafeAreaProvider>
      <TravelMate />
    </SafeAreaProvider>
  )
}
