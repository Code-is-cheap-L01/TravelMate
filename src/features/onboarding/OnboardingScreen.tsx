import { useAuthStore } from '../../store/authStore';
import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing, radius, typography } from '../../shared/theme';
import { Button, Page } from '../../shared/Primitives';

export function OnboardingScreen({
  onContinue,
  onSignIn,
}: {
  onContinue: () => void;
  onSignIn: () => void;
}) {
  const signedIn = useAuthStore(state => !!state.session);
  const expired = useAuthStore(state => state.expired);
  return (
    <Page>
      <View style={styles.hero}>
        <View style={styles.icon}>
          <Text style={styles.iconText}>✦</Text>
        </View>
        <Text style={styles.eyebrow}>ĐI CÙNG NHAU, VUI HƠN</Text>
        <Text style={styles.title}>Mọi kế hoạch,{'\n'}chung một hành trình.</Text>
        <Text style={styles.description}>
          Lên lịch trình, theo dõi chuyến đi và chia sẻ chi phí cùng cả nhóm.
        </Text>
        <View style={styles.route}>
          <View style={styles.routeDot} />
          <View style={styles.routeLine} />
          <View style={[styles.routeDot, styles.routeDotEnd]} />
          <Text style={styles.routeLabel}>Khởi hành</Text>
          <Text style={[styles.routeLabel, styles.routeLabelEnd]}>Cùng nhau</Text>
        </View>
      </View>
      <View style={styles.actions}>
        {expired && <Text style={styles.caption}>Phiên khách đã hết hạn. Hãy tạo phiên mới để tiếp tục.</Text>}
        <Button label="Bắt đầu khám phá" onPress={onContinue} />
        <Button label={signedIn ? "Đổi tên hiển thị" : "Tạo tài khoản khách"} onPress={onSignIn} variant="quiet" />
      </View>
      <Text style={styles.caption}>Chuyến đi của bạn, được kết nối trọn vẹn.</Text>
    </Page>
  );
}

const styles = StyleSheet.create({
  hero: { flex: 1, justifyContent: 'center', minHeight: 480 },
  icon: {
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    height: 56,
    justifyContent: 'center',
    marginBottom: spacing.xxxl,
    width: 56,
  },
  iconText: { color: colors.primary, fontSize: 28 },
  eyebrow: {
    color: colors.primary,
    ...typography.badge,
    letterSpacing: 2,
    marginBottom: spacing.md,
  },
  title: { color: colors.ink, ...typography.display },
  description: {
    color: colors.muted,
    ...typography.lead,
    marginTop: spacing.lg,
    maxWidth: 310,
  },
  route: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.xl,
    height: 116,
    justifyContent: 'center',
    marginTop: spacing.xxxl,
    paddingHorizontal: spacing.xl,
  },
  routeDot: {
    backgroundColor: colors.primary,
    borderColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 3,
    height: 18,
    left: 22,
    position: 'absolute',
    top: 28,
    width: 18,
  },
  routeDotEnd: {
    backgroundColor: colors.warning,
    left: 'auto',
    right: 22,
    top: 68,
  },
  routeLine: {
    backgroundColor: colors.primary,
    height: 2,
    left: 40,
    opacity: 0.35,
    position: 'absolute',
    right: 40,
    top: 58,
    transform: [{ rotate: '-13deg' }],
  },
  routeLabel: { color: colors.ink, ...typography.label, marginTop: 38 },
  routeLabelEnd: { alignSelf: 'flex-end', marginTop: -spacing.xs },
  actions: { gap: spacing.sm },
  caption: { color: colors.muted, ...typography.caption, textAlign: 'center' },
});
