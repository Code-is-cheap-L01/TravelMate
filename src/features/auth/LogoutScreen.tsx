import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../../shared/theme';
import { Button, Card, Page } from '../../shared/Primitives';

export function LogoutScreen({
  onCancel,
  onConfirm,
}: {
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Page>
      <View style={styles.container}>
        <Card style={styles.card}>
          <View style={styles.icon}><Text style={styles.iconText}>↪</Text></View>
          <Text style={styles.title}>Đăng xuất khỏi TravelMate?</Text>
          <Text style={styles.body}>
            Đây là màn hình minh họa. Phiên đăng nhập chưa được kết nối với backend.
          </Text>
          <Button label="Ở lại ứng dụng" onPress={onCancel} variant="secondary" />
          <Button label="Đăng xuất" onPress={onConfirm} variant="danger" />
        </Card>
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', minHeight: 400 },
  card: { alignItems: 'center', gap: 16, padding: 24 },
  icon: { alignItems: 'center', backgroundColor: colors.dangerSoft, borderRadius: 28, height: 56, justifyContent: 'center', width: 56 },
  iconText: { color: colors.danger, fontSize: 26 },
  title: { color: colors.ink, fontSize: 22, fontWeight: '900', textAlign: 'center' },
  body: { color: colors.muted, fontSize: 14, lineHeight: 21, textAlign: 'center' },
});
