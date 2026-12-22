import { StatusBar, Text } from 'react-native'
import { NavigationContainer, type NavigatorScreenParams } from '@react-navigation/native'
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
import { colors } from './shared/theme'

type MainTabs = { home: undefined; trips: undefined; expenses: undefined; profile: undefined }
type Routes = {
  main: NavigatorScreenParams<MainTabs> | undefined
  live: undefined
  settings: undefined
  onboarding: undefined
  survey: undefined
  auth: { mode: 'login' | 'signup' | 'confirmation' }
  logout: undefined
}

const Stack = createNativeStackNavigator<Routes>()
const Tabs = createBottomTabNavigator<MainTabs>()
const icons = { home: '⌂', trips: '◈', expenses: '₫', profile: '◉' }

export default function App() {
  return (
    <NavigationContainer>
      <StatusBar barStyle="dark-content" />
      <Stack.Navigator screenOptions={{ headerTintColor: colors.primary, headerBackTitle: 'Quay lại' }}>
        <Stack.Screen name="main" options={{ headerShown: false }}>
          {({ navigation }) => (
            <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: colors.surface }}>
              <Tabs.Navigator screenOptions={({ route }) => ({
                headerShown: false,
                tabBarActiveTintColor: colors.primary,
                tabBarInactiveTintColor: colors.muted,
                tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 22 }}>{icons[route.name]}</Text>,
              })}>
                <Tabs.Screen name="home" options={{ title: 'Trang chủ' }}>
                  {({ navigation: tabs }) => <HomeScreen onOpenProfile={() => tabs.navigate('profile')} />}
                </Tabs.Screen>
                <Tabs.Screen name="trips" options={{ title: 'Chuyến đi' }}>
                  {({ navigation: tabs }) => <TripsScreen onLive={() => navigation.navigate('live')} onExpenses={() => tabs.navigate('expenses')} />}
                </Tabs.Screen>
                <Tabs.Screen name="expenses" options={{ title: 'Chi phí' }} component={TripWorkspace} />
                <Tabs.Screen name="profile" options={{ title: 'Hồ sơ' }}>
                  {() => <ProfileScreen onSettings={() => navigation.navigate('settings')} />}
                </Tabs.Screen>
              </Tabs.Navigator>
            </SafeAreaView>
          )}
        </Stack.Screen>
        <Stack.Screen name="live" options={{ headerShown: false }}>
          {({ navigation }) => <LiveTrip onBack={navigation.goBack} onHome={() => navigation.popTo('main', { screen: 'home' })} />}
        </Stack.Screen>
        <Stack.Screen name="settings" options={{ title: 'Cài đặt' }}>
          {({ navigation }) => <SettingsScreen onNavigate={next => {
            if (next === 'login' || next === 'signup') navigation.navigate('auth', { mode: next })
            else navigation.navigate(next)
          }} />}
        </Stack.Screen>
        <Stack.Screen name="onboarding" options={{ title: 'Giới thiệu' }}>
          {({ navigation }) => <OnboardingScreen onContinue={() => navigation.navigate('survey')} onSignIn={() => navigation.navigate('auth', { mode: 'login' })} />}
        </Stack.Screen>
        <Stack.Screen name="survey" options={{ title: 'Sở thích' }}>
          {({ navigation }) => <SurveyScreen onDone={() => navigation.popTo('main', { screen: 'home' })} />}
        </Stack.Screen>
        <Stack.Screen name="auth" options={{ headerShown: false }}>
          {({ navigation, route }) => (
            <SafeAreaView style={{ flex: 1 }}>
              <AuthScreen mode={route.params.mode} onBack={navigation.goBack} onChangeMode={mode => navigation.setParams({ mode })} />
            </SafeAreaView>
          )}
        </Stack.Screen>
        <Stack.Screen name="logout" options={{ title: 'Tài khoản' }}>
          {({ navigation }) => <LogoutScreen onCancel={navigation.goBack} onConfirm={() => navigation.reset({ index: 1, routes: [{ name: 'main' }, { name: 'onboarding' }] })} />}
        </Stack.Screen>
      </Stack.Navigator>
    </NavigationContainer>
  )
}
