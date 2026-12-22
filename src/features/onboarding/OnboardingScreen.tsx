import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../../shared/theme';
import { Button, Page } from '../../shared/Primitives';

export function OnboardingScreen({
  onContinue,
  onSignIn,
}: {
  onContinue: () => void;
  onSignIn: () => void;
}) {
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
          <Text style={styles.routeLabel}>Đà Lạt</Text>
          <Text style={[styles.routeLabel, styles.routeLabelEnd]}>Cùng nhau</Text>
        </View>
      </View>
      <View style={styles.actions}>
        <Button label="Bắt đầu khám phá" onPress={onContinue} />
        <Button label="Tôi đã có tài khoản" onPress={onSignIn} variant="quiet" />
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
    borderRadius: 28,
    height: 56,
    justifyContent: 'center',
    marginBottom: 32,
    width: 56,
  },
  iconText: { color: colors.primary, fontSize: 28 },
  eyebrow: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 2,
    marginBottom: 14,
  },
  title: { color: colors.ink, fontSize: 36, fontWeight: '900', lineHeight: 43 },
  description: {
    color: colors.muted,
    fontSize: 16,
    lineHeight: 24,
    marginTop: 16,
    maxWidth: 310,
  },
  route: {
    backgroundColor: colors.primarySoft,
    borderRadius: 20,
    height: 116,
    justifyContent: 'center',
    marginTop: 32,
    paddingHorizontal: 22,
  },
  routeDot: {
    backgroundColor: colors.primary,
    borderColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 3,
    height: 18,
    left: 22,
    position: 'absolute',
    top: 28,
    width: 18,
  },
  routeDotEnd: {
    backgroundColor: colors.accent,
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
  routeLabel: { color: colors.ink, fontSize: 13, fontWeight: '700', marginTop: 38 },
  routeLabelEnd: { alignSelf: 'flex-end', marginTop: -4 },
  actions: { gap: 8 },
  caption: { color: colors.muted, fontSize: 12, textAlign: 'center' },
});
