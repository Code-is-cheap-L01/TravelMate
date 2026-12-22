import LiveTrip from "../live/LiveTrip";
import { useState } from "react";
import {
  Pressable,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { AuthScreen } from "./components/auth/AuthScreens";
import { HomeScreen } from "./components/home/HomeScreen";
import { LogoutScreen } from "./components/logout/LogoutScreen";
import { OnboardingScreen } from "./components/onboarding/OnboardingScreen";
import { ProfileScreen } from "./components/profile/ProfileScreen";
import { SettingsScreen } from "./components/settings/SettingsScreen";
import { SurveyScreen } from "./components/surveys/SurveyScreen";
import { colors } from "./constants/theme";
// @ts-ignore - Component JS cua Task 5 chua co file khai bao type rieng
import TripWorkspace from "./TripWorkspace";

type Screen =
  | "home"
  | "live"
  | "trip"
  | "profile"
  | "settings"
  | "onboarding"
  | "survey"
  | "login"
  | "signup"
  | "confirmation"
  | "logout";

const tabs: Array<{
  key: "live" | "home" | "trip" | "profile" | "settings";
  label: string;
  icon: string;
}> = [
  { key: "home", label: "Khám phá", icon: "⌂" },
  { key: "trip", label: "Chuyến đi", icon: "◈" },
  { key: "live", label: "Trực tiếp", icon: "◎" },
  { key: "profile", label: "Hồ sơ", icon: "◉" },
  { key: "settings", label: "Cài đặt", icon: "⚙" },
];

export default function App() {
  const [screen, setScreen] = useState<Screen>("home");

  const mainScreen =
    screen === "home" ||
    screen === "live" ||
    screen === "trip" ||
    screen === "profile" ||
    screen === "settings";

  function navigateToAuth(next: "login" | "signup" | "confirmation") {
    setScreen(next);
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.content}>
        {screen === "home" ? (
          <HomeScreen onOpenProfile={() => setScreen("profile")} />
        ) : null}
        {screen === "live" ? <LiveTrip /> : null}
        {screen === "trip" ? <TripWorkspace /> : null}
        {screen === "profile" ? (
          <ProfileScreen onEdit={() => setScreen("settings")} />
        ) : null}
        {screen === "settings" ? (
          <SettingsScreen onNavigate={setScreen} />
        ) : null}
        {screen === "onboarding" ? (
          <OnboardingScreen
            onContinue={() => setScreen("survey")}
            onSignIn={() => setScreen("login")}
          />
        ) : null}
        {screen === "survey" ? (
          <SurveyScreen onDone={() => setScreen("home")} />
        ) : null}
        {screen === "login" ||
        screen === "signup" ||
        screen === "confirmation" ? (
          <AuthScreen
            mode={screen}
            onBack={() => setScreen("home")}
            onChangeMode={navigateToAuth}
          />
        ) : null}
        {screen === "logout" ? (
          <LogoutScreen
            onCancel={() => setScreen("settings")}
            onConfirm={() => setScreen("onboarding")}
          />
        ) : null}
      </View>
      {mainScreen ? (
        <View style={styles.tabBar}>
          {tabs.map((tab) => {
            const active = screen === tab.key;
            return (
              <Pressable
                accessibilityRole="button"
                key={tab.key}
                onPress={() => setScreen(tab.key)}
                style={styles.tab}
              >
                <Text style={[styles.tabIcon, active && styles.tabActive]}>
                  {tab.icon}
                </Text>
                <Text style={[styles.tabLabel, active && styles.tabActive]}>
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <Pressable onPress={() => setScreen("home")} style={styles.backToHome}>
          <Text style={styles.backText}>‹ Về trang chủ</Text>
        </Pressable>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: colors.background, flex: 1 },
  content: { flex: 1 },
  tabBar: {
    backgroundColor: colors.surface,
    borderTopColor: colors.border,
    borderTopWidth: 1,
    flexDirection: "row",
    justifyContent: "space-around",
    paddingBottom: 6,
    paddingTop: 8,
  },
  tab: { alignItems: "center", flex: 1, gap: 3, paddingVertical: 3 },
  tabIcon: { color: colors.muted, fontSize: 20 },
  tabLabel: { color: colors.muted, fontSize: 10, fontWeight: "700" },
  tabActive: { color: colors.primary, fontWeight: "900" },
  backToHome: {
    alignSelf: "flex-start",
    paddingHorizontal: 22,
    paddingVertical: 12,
  },
  backText: { color: colors.primary, fontSize: 13, fontWeight: "700" },
});
