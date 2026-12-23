import { AccountLiveTrip } from './features/live-trip/AccountLiveTrip'
import { validateInviteCodeInput } from './features/trips/itineraryValidation'
import Ionicons from '@expo/vector-icons/Ionicons'
import { useFonts } from 'expo-font'
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular'
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold'
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold'
import { useAuthStore } from './store/authStore'
import { AccountProvider } from './store/AccountProvider'
import { AccountScreen } from './features/trips/AccountScreen'
import { useEffect, useState } from 'react'
import { sessions } from './api'
import { Button, Page } from './shared/Primitives'
import { Linking, StatusBar, Text } from 'react-native'
import { NavigationContainer, useNavigationContainerRef, type NavigatorScreenParams } from '@react-navigation/native'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AuthScreen } from './features/auth/AuthScreens'
import { LogoutScreen } from './features/auth/LogoutScreen'
import { HomeScreen } from './features/home/HomeScreen'
import { ProfileScreen } from './features/profile/ProfileScreen'
import { SettingsScreen } from './features/settings/SettingsScreen'
import { OnboardingScreen } from './features/onboarding/OnboardingScreen'
import { SurveyScreen } from './features/onboarding/SurveyScreen'
import LiveTrip from './features/live-trip/LiveTrip'
import { TripsScreen } from './features/trips/TripsScreen'
import TripWorkspace from './features/expenses/TripWorkspace'
import { colors, typography, fonts } from './shared/theme'

type MainTabs = { home: undefined; trips: undefined; expenses: undefined; profile: undefined }
type Routes = {
  main: NavigatorScreenParams<MainTabs> | undefined
  live: { tripId: string } | undefined
  demoLedger: undefined
  settings: undefined
  onboarding: undefined
  survey: undefined
  auth: undefined
  logout: undefined
}

const Stack = createNativeStackNavigator<Routes>()
const Tabs = createBottomTabNavigator<MainTabs>()
const icons = { home: 'home-outline', trips: 'map-outline', expenses: 'wallet-outline', profile: 'person-outline' } as const

export default function App() {
  const [fontsLoaded, fontError] = useFonts({ ...Ionicons.font, Inter_400Regular, Inter_600SemiBold, Inter_700Bold })
  const navigationRef = useNavigationContainerRef<Routes>()
  const [invite, setInvite] = useState<string>()
  const [ready, setReady] = useState(false)
  useEffect(() => {
    function receive(url?: string | null) {
      if (!url || !/^travelmate:\/\/join[?\/]/i.test(url)) return
      const result = validateInviteCodeInput(url)
      if (result.valid) setInvite(result.code)
    }
    void Linking.getInitialURL().then(receive).catch(() => undefined)
    const listener = Linking.addEventListener('url', e => receive(e.url))
    return () => listener.remove()
  }, [])
  const accountId = useAuthStore(state => state.session?.user.id)
  useEffect(() => {
    if (!ready || !invite) return
    if (accountId) navigationRef.navigate('main', { screen: 'trips' })
    else navigationRef.navigate('auth')
  }, [ready, invite, accountId, navigationRef])
  const [boot, setBoot] = useState<'loading' | 'failed' | 'ready'>('loading')
  useEffect(() => {
    if (boot !== 'loading') return
    let active = true
    sessions.restore().then(() => {
      if (!active) return
      setBoot('ready')
      // Keep the offline itinerary usable while validating the restored session.
      void sessions.verify().catch(() => {})
    }).catch(() => { if (active) setBoot('failed') })
    return () => { active = false }
  }, [boot])

  if (boot === 'loading' || (!fontsLoaded && !fontError)) return <SafeAreaView><Text>Đang mở TravelMate…</Text></SafeAreaView>
  if (boot === 'failed') return (
    <SafeAreaView style={{ flex: 1 }}>
      <Page>
        <Text>Không đọc được phiên đã lưu trên thiết bị.</Text>
        <Button label="Thử lại" onPress={() => setBoot('loading')} />
      </Page>
    </SafeAreaView>
  )
  return (
    <AccountProvider>
    <NavigationContainer ref={navigationRef} onReady={() => setReady(true)}>
      <StatusBar barStyle="dark-content" />
      <Stack.Navigator screenOptions={{
        headerTintColor: colors.primary,
        headerTitleStyle: { fontFamily: fonts.bold, color: colors.ink },
        contentStyle: { backgroundColor: colors.background },
        headerBackTitle: 'Quay lại',
      }}>
        <Stack.Screen name="main" options={{ headerShown: false }}>
          {({ navigation }) => (
            <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: colors.surface }}>
              <Tabs.Navigator screenOptions={({ route }) => ({
                headerShown: false,
                sceneStyle: { backgroundColor: colors.background },
                tabBarIconStyle: { height: 20 },
                tabBarLabelStyle: typography.badge,
                tabBarActiveTintColor: colors.primary,
                tabBarInactiveTintColor: colors.muted,
                tabBarIcon: ({ color }) => <Ionicons name={icons[route.name]} color={color} size={20} />,
              })}>
                <Tabs.Screen name="home" options={{ title: 'Trang chủ' }}>
                  {({ navigation: tabs }) => accountId
                    ? <AccountScreen key={accountId} section="home" openProfile={() => tabs.navigate('profile')} openTrips={() => tabs.navigate('trips')} openExpenses={() => tabs.navigate('expenses')} />
                    : <HomeScreen openTrips={() => tabs.navigate('trips')} openExpenses={() => tabs.navigate('expenses')} onOpenProfile={() => tabs.navigate('profile')} />}
                </Tabs.Screen>
                <Tabs.Screen name="trips" options={{ title: 'Chuyến đi' }}>
                  {({ navigation: tabs }) => accountId
                    ? <AccountScreen key={accountId} section="trips" code={invite} clearCode={() => setInvite(undefined)}
                        openLive={tripId => navigation.navigate('live', { tripId })} openDemo={() => navigation.navigate('live')} openTrips={() => tabs.navigate('trips')} openExpenses={() => tabs.navigate('expenses')} />
                    : <TripsScreen onLive={() => navigation.navigate('live')} onExpenses={() => tabs.navigate('expenses')} />}
                </Tabs.Screen>
                <Tabs.Screen name="expenses" options={{ title: 'Chi phí' }} >
                  {({ navigation: tabs }) => accountId
                    ? <AccountScreen key={accountId} section="expenses" openLedger={() => navigation.navigate('demoLedger')} openTrips={() => tabs.navigate('trips')} openExpenses={() => tabs.navigate('expenses')} />
                    : <TripWorkspace />}
                </Tabs.Screen>
                <Tabs.Screen name="profile" options={{ title: 'Hồ sơ' }}>
                  {() => <ProfileScreen onAccount={() => navigation.navigate('auth')} onSettings={() => navigation.navigate('settings')} />}
                </Tabs.Screen>
              </Tabs.Navigator>
            </SafeAreaView>
          )}
        </Stack.Screen>
        <Stack.Screen name="demoLedger" component={TripWorkspace} options={{ title: 'Sổ chi phí mẫu' }} />
        <Stack.Screen name="live" options={{ headerShown: false }}>
          {({ navigation, route }) => route.params?.tripId
            ? accountId ? <AccountLiveTrip tripId={route.params.tripId} onBack={navigation.goBack}
              onHome={() => navigation.popTo('main', { screen: 'home' })} />
              : <Button label="Quay lại" onPress={navigation.goBack} />
            : <LiveTrip onBack={navigation.goBack} onHome={() => navigation.popTo('main', { screen: 'home' })} />}
        </Stack.Screen>
        <Stack.Screen name="settings" options={{ title: 'Cài đặt' }}>
          {({ navigation }) => <SettingsScreen onNavigate={next => navigation.navigate(next)} />}
        </Stack.Screen>
        <Stack.Screen name="onboarding" options={{ title: 'Giới thiệu' }}>
          {({ navigation }) => <OnboardingScreen onContinue={() => navigation.navigate('survey')} onSignIn={() => navigation.navigate('auth')} />}
        </Stack.Screen>
        <Stack.Screen name="survey" options={{ title: 'Sở thích' }}>
          {({ navigation }) => <SurveyScreen onDone={() => navigation.popTo('main', { screen: 'home' })} />}
        </Stack.Screen>
        <Stack.Screen name="auth" options={{ title: 'Tài khoản khách' }}>
          {({ navigation }) => <AuthScreen onDone={() => navigation.popTo('main', { screen: invite ? 'trips' : 'profile' })} />}
        </Stack.Screen>
        <Stack.Screen name="logout" options={{ title: 'Tài khoản' }}>
          {({ navigation }) => <LogoutScreen onCancel={navigation.goBack} onConfirm={async () => {
            await sessions.logout()
            navigation.reset({ index: 0, routes: [{ name: 'main' }] })
          }} />}
        </Stack.Screen>
      </Stack.Navigator>
    </NavigationContainer>
    </AccountProvider>
  )
}
