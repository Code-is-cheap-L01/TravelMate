import { AppModal, Button, Icon, TextField } from "../../../shared/pilot";
import { useEffect, useState } from "react";
import {
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { colors, spacing, radius, typography } from "../../../shared/theme";
import {
  extractInviteCode,
  validateInviteCodeInput,
} from "../itineraryValidation";

interface JoinTripModalProps {
  visible: boolean;
  initialCode?: string | null;
  onClose: () => void;
  onJoin: (inviteCode: string) => Promise<void>;
}

export function JoinTripModal({
  visible,
  initialCode,
  onClose,
  onJoin,
}: JoinTripModalProps) {
  const [rawInput, setRawInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setRawInput(initialCode ?? "");
    setError(null);
    setSubmitting(false);
  }, [visible, initialCode]);

  const extracted = extractInviteCode(rawInput);

  async function handleJoin() {
    const check = validateInviteCodeInput(rawInput);
    if (!check.valid) {
      setError(check.error ?? "Mã mời không hợp lệ.");
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await onJoin(check.code);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tham gia chuyến đi. Vui lòng thử lại.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppModal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Pressable accessible={false} style={styles.backdrop} onPress={onClose} />
        <ScrollView keyboardShouldPersistTaps="handled" style={styles.card}
          contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
          <Icon name="members" size="navigation" color={colors.primary} />
          <Text accessibilityRole="header" style={styles.title}>Tham gia chuyến đi</Text>
          <Text style={styles.subtitle}>
            Dán mã hoặc đường dẫn do trưởng đoàn gửi để mở lịch trình chung.
          </Text>
          <TextField label="Mã mời hoặc đường dẫn" error={error ?? undefined}
            value={rawInput}
            onChangeText={(text) => {
              setRawInput(text);
              setError(null);
            }}
            placeholder="Dán mã mời hoặc đường dẫn"
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="done"
            onSubmitEditing={() => { if (!submitting) void handleJoin(); }}
          />

          {rawInput.includes("join") && extracted ? (
            <View style={styles.detectedBox}>
              <Text style={styles.detectedLabel}>Mã mời trong đường dẫn</Text>
              <Text style={styles.detectedCode}>{extracted}</Text>
            </View>
          ) : null}

          <Button label="Tham gia ngay" loading={submitting} onPress={() => void handleJoin()} />
          <Button label="Đóng" variant="quiet" disabled={submitting} onPress={onClose} />
        </ScrollView>
      </KeyboardAvoidingView>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center",
    padding: spacing.xl,
  },
  backdrop: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.scrim,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    maxWidth: 400,
    flexGrow: 0, maxHeight: "100%",
    width: "100%",
  },
  title: { color: colors.ink, ...typography.section },
  subtitle: {
    color: colors.muted,
    ...typography.body,
    marginTop: 6,
  },
  detectedBox: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    marginTop: spacing.sm,
    padding: 10,
  },
  detectedLabel: { color: colors.primaryDark, ...typography.badge },
  detectedCode: {
    color: colors.ink,
    ...typography.label,
    marginTop: 2,
  },
});
