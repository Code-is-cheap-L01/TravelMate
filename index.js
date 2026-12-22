import { registerRootComponent } from 'expo'
import TravelMate from './src/App'
import { SafeAreaProvider } from 'react-native-safe-area-context'

function App() {
  return (
    <SafeAreaProvider>
      <TravelMate />
    </SafeAreaProvider>
  )
}

registerRootComponent(App)
