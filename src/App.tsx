import { initializeMonitoring } from './monitoring/firebase'
import { saveBank } from './features/expenses/vietqr/bankStorage'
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
import { Button, Card, MotionProvider, Page, StatusMessage, useReducedMotion } from './shared/pilot'
import { ActivityIndicator, Linking, StatusBar, Text, useWindowDimensions } from 'react-native'
import { NavigationContainer, useNavigationContainerRef, type NavigatorScreenParams } from '@react-navigation/native'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { AuthScreen } from './features/auth/AuthScreens'
import { LogoutScreen } from './features/auth/LogoutScreen'
import { ProfileScreen } from './features/profile/ProfileScreen'
import { SettingsScreen } from './features/settings/SettingsScreen'
import { OnboardingScreen } from './features/onboarding/OnboardingScreen'
import { SurveyScreen } from './features/onboarding/SurveyScreen'
import { colors, typography, fonts, spacing } from './shared/theme'

type MainTabs = { home: undefined; trips: undefined; expenses: undefined; profile: undefined }
type Routes = {
  main: NavigatorScreenParams<MainTabs> | undefined
  live: { tripId: string }
  settings: undefined
  onboarding: undefined
  survey: undefined
  auth: { mode: 'login' | 'register' | 'guest' | 'upgrade' } | undefined
  logout: undefined
}

const Stack = createNativeStackNavigator<Routes>()
const Tabs = createBottomTabNavigator<MainTabs>()
const icons = {
  home: ['home-outline', 'home'], trips: ['map-outline', 'map'],
  expenses: ['wallet-outline', 'wallet'], profile: ['person-outline', 'person'],
} as const

export default function App() {
  return <MotionProvider><AppNavigation /></MotionProvider>
}

function AppNavigation() {
  const reducedMotion = useReducedMotion()
  const { fontScale } = useWindowDimensions()
  const { bottom } = useSafeAreaInsets()
  const largeTabs = fontScale > 1.1
  useEffect(() => { void initializeMonitoring() }, [])
  const [fontsLoaded, fontError] = useFonts({ ...Ionicons.font, Inter_400Regular, Inter_600SemiBold, Inter_700Bold })
  const navigationRef = useNavigationContainerRef<Routes>()
  const [interests, setInterests] = useState<string[]>()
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
  useEffect(() => { if (accountId) setInterests(undefined) }, [accountId])
  useEffect(() => {
    if (!ready || !invite) return
    if (accountId) navigationRef.navigate('main', { screen: 'trips' })
    else navigationRef.navigate('auth', { mode: 'login' })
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

  if (boot === 'loading' || (!fontsLoaded && !fontError)) return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', gap: spacing.md }}>
      <ActivityIndicator size="large" color={colors.primary} />
      <Text accessibilityLiveRegion="polite" style={{ color: colors.ink }}>Đang mở TravelMate…</Text>
    </SafeAreaView>
  )
  if (boot === 'failed') return (
    <SafeAreaView style={{ flex: 1 }}>
      <Page>
        <Card>
          <StatusMessage tone="error" message="Không đọc được phiên đã lưu trên thiết bị." />
          <Button label="Thử lại" onPress={() => setBoot('loading')} />
        </Card>
      </Page>
    </SafeAreaView>
  )
  return (
    <AccountProvider interests={interests}>
    <NavigationContainer key={accountId ?? "welcome"} ref={navigationRef} onReady={() => setReady(true)}>
      <StatusBar barStyle="dark-content" />
      <Stack.Navigator initialRouteName={accountId ? "main" : "onboarding"} screenOptions={{
        animation: reducedMotion ? 'none' : 'default',
        headerTintColor: colors.primary,
        headerShadowVisible: false,
        headerTitleAlign: 'center',
        headerTitleStyle: { fontFamily: fonts.bold, color: colors.ink },
        contentStyle: { backgroundColor: colors.background },
        headerBackTitle: 'Quay lại',
      }}>
        {accountId && <>
        <Stack.Screen name="main" options={{ headerShown: false }}>
          {({ navigation }) => (
            <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: colors.surface }}>
              <Tabs.Navigator screenOptions={({ route }) => ({
                headerShown: false,
                sceneStyle: { backgroundColor: colors.background },
                tabBarHideOnKeyboard: true,
                tabBarVisibilityAnimationConfig: reducedMotion ? {
                  show: { animation: 'timing', config: { duration: 0 } },
                  hide: { animation: 'timing', config: { duration: 0 } },
                } : undefined,
                tabBarStyle: {
                  borderTopColor: colors.border, backgroundColor: colors.surface,
                  ...(largeTabs && { height: bottom + 32 + Math.ceil(2 * typography.badge.lineHeight * fontScale) }),
                },
                tabBarLabelPosition: 'below-icon',
                tabBarLabel: largeTabs ? ({ children, color }) => (
                  <Text style={{ ...typography.badge, color, textAlign: 'center' }}>{children}</Text>
                ) : undefined,
                tabBarIconStyle: { height: 20 },
                tabBarLabelStyle: typography.badge,
                tabBarActiveTintColor: colors.primary,
                tabBarInactiveTintColor: colors.muted,
                tabBarIcon: ({ color, focused }) => <Ionicons name={icons[route.name][focused ? 1 : 0]} color={color} size={20} />,
              })}>
                <Tabs.Screen name="home" options={{ title: 'Trang chủ' }}>
                  {({ navigation: tabs }) => <AccountScreen key={accountId} section="home" openProfile={() => tabs.navigate('profile')} openTrips={() => tabs.navigate('trips')} openExpenses={() => tabs.navigate('expenses')} />}
                </Tabs.Screen>
                <Tabs.Screen name="trips" options={{ title: 'Chuyến đi' }}>
                  {({ navigation: tabs }) => <AccountScreen key={accountId} section="trips" code={invite} clearCode={() => setInvite(undefined)}
                        openLive={tripId => navigation.navigate('live', { tripId })} openTrips={() => tabs.navigate('trips')} openExpenses={() => tabs.navigate('expenses')} />}
                </Tabs.Screen>
                <Tabs.Screen name="expenses" options={{ title: 'Chi phí' }} >
                  {({ navigation: tabs }) => <AccountScreen key={accountId} section="expenses" openTrips={() => tabs.navigate('trips')} openExpenses={() => tabs.navigate('expenses')} />}
                </Tabs.Screen>
                <Tabs.Screen name="profile" options={{ title: 'Hồ sơ' }}>
                  {() => <ProfileScreen onUpgrade={() => navigation.navigate('auth', { mode: 'upgrade' })} onAccount={() => navigation.navigate('auth')} onSettings={() => navigation.navigate('settings')} />}
                </Tabs.Screen>
              </Tabs.Navigator>
            </SafeAreaView>
          )}
        </Stack.Screen>
        <Stack.Screen name="live" options={{ headerShown: false }}>
          {({ navigation, route }) => <AccountLiveTrip tripId={route.params.tripId} onBack={navigation.goBack}
            onHome={() => navigation.popTo('main', { screen: 'home' })} />}
        </Stack.Screen>
        <Stack.Screen name="logout" options={{ title: 'Tài khoản' }}>
          {({ navigation }) => <LogoutScreen onCancel={navigation.goBack} onConfirm={async () => {
            setInterests(undefined)
            setInvite(undefined)
            await saveBank(accountId)
            await sessions.signOut()
          }} />}
        </Stack.Screen>
        <Stack.Screen name="settings" options={{ title: 'Cài đặt' }}>
          {({ navigation }) => <SettingsScreen onNavigate={next => navigation.navigate(next)} />}
        </Stack.Screen>
        </>}
        <Stack.Screen name="onboarding" options={{ title: 'Giới thiệu', headerShown: !!accountId }}>
          {({ navigation }) => <OnboardingScreen onContinue={() => navigation.navigate('survey')} onSignIn={mode => navigation.navigate('auth', { mode })} />}
        </Stack.Screen>
        <Stack.Screen name="survey" options={{ title: 'Sở thích' }}>
          {({ navigation }) => <SurveyScreen onDone={choices => { if (accountId) navigation.goBack(); else { setInterests(choices); navigation.navigate('auth', { mode: 'guest' }) } }} />}
        </Stack.Screen>
        <Stack.Screen name="auth" options={{ title: 'Tài khoản' }}>
          {({ navigation, route }) => <AuthScreen initial={route.params?.mode} onDone={() => { if (accountId) navigation.goBack() }} />}
        </Stack.Screen>
      </Stack.Navigator>
    </NavigationContainer>
    </AccountProvider>
  )
}
