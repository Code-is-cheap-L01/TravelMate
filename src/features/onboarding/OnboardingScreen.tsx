import { TravelBanner } from '../../shared/TravelBanner';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuthStore } from '../../store/authStore';
import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing, typography } from '../../shared/theme';
import { Button, Page } from '../../shared/pilot';

export function OnboardingScreen({
  onContinue,
  onSignIn,
}: {
  onContinue: () => void;
  onSignIn: (mode: 'login' | 'register' | 'guest') => void;
}) {
  const signedIn = useAuthStore(state => !!state.session);
  const expired = useAuthStore(state => state.expired);
  return (
    <SafeAreaView edges={signedIn ? [] : ['top', 'left', 'right', 'bottom']} style={styles.safe}>
    <Page>
      <View style={styles.hero}>
        <TravelBanner />
        <Text style={styles.title}>Một hành trình cho cả nhóm</Text>
        <Text style={styles.description}>Cùng lên lịch, theo dõi từng chặng và chia chi phí chuyến đi.</Text>
      </View>
      <View style={styles.actions}>
        {expired && <Text accessibilityRole="alert" style={styles.caption}>Phiên đã hết hạn. Vui lòng đăng nhập lại.</Text>}
        {!signedIn && <>
          <Button label="Đăng nhập" onPress={() => onSignIn('login')} />
          <Button label="Đăng ký" onPress={() => onSignIn('register')} variant="secondary" />
        </>}
        <Button icon="trips" label="Bắt đầu khám phá" onPress={onContinue} variant={signedIn ? 'primary' : 'quiet'} />
        <Button label={signedIn ? "Đổi tên hiển thị" : "Tạo tài khoản khách"} onPress={() => onSignIn('guest')} variant="quiet" />
      </View>
      <Text style={styles.caption}>Bạn có thể thay đổi sở thích trong Cài đặt.</Text>
    </Page>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  hero: { flexGrow: 1, gap: spacing.lg, justifyContent: 'center' },
  title: { ...typography.headline, textAlign: 'center', color: colors.ink },
  description: { ...typography.lead, textAlign: 'center', color: colors.muted },
  actions: { gap: spacing.sm },
  caption: { color: colors.muted, ...typography.caption, textAlign: 'center' },
});
