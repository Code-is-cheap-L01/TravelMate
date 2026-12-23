import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { colors } from "../../constants/theme";
import {
  extractInviteCode,
  validateInviteCodeInput,
} from "../../utils/itineraryValidation";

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
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.card}>
          <Text style={styles.title}>Tham gia chuyến đi</Text>
          <Text style={styles.subtitle}>
            Nhập mã mời hoặc dán Deep Link (travelmate://join?code=...) mà trưởng
            đoàn đã gửi cho bạn.
          </Text>

          <Text style={styles.label}>Mã mời hoặc đường dẫn *</Text>
          <TextInput
            style={[styles.input, error && styles.inputError]}
            value={rawInput}
            onChangeText={(text) => {
              setRawInput(text);
              setError(null);
            }}
            placeholder="Dán mã mời hoặc link travelmate://join?code=..."
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            autoCorrect={false}
          />

          {rawInput.includes("join") && extracted ? (
            <View style={styles.detectedBox}>
              <Text style={styles.detectedLabel}>Mã trích xuất từ Deep Link:</Text>
              <Text style={styles.detectedCode}>{extracted}</Text>
            </View>
          ) : null}

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <View style={styles.actions}>
            <Pressable
              onPress={onClose}
              disabled={submitting}
              style={styles.cancelBtn}
            >
              <Text style={styles.cancelText}>Đóng</Text>
            </Pressable>
            <Pressable
              onPress={() => void handleJoin()}
              disabled={submitting}
              style={[styles.joinBtn, submitting && styles.btnDisabled]}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.joinText}>Tham gia ngay</Text>
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center",
    padding: 20,
  },
  backdrop: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(15, 23, 42, 0.5)",
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 22,
    maxWidth: 400,
    padding: 22,
    width: "100%",
  },
  title: { color: colors.ink, fontSize: 20, fontWeight: "900" },
  subtitle: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 6,
  },
  label: {
    color: colors.ink,
    fontSize: 12.5,
    fontWeight: "700",
    marginBottom: 6,
    marginTop: 14,
  },
  input: {
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: 12,
    borderWidth: 1,
    color: colors.ink,
    fontSize: 14,
    minHeight: 48,
    paddingHorizontal: 12,
  },
  inputError: { borderColor: colors.danger },
  detectedBox: {
    backgroundColor: colors.primarySoft,
    borderRadius: 10,
    marginTop: 8,
    padding: 10,
  },
  detectedLabel: { color: colors.primaryDark, fontSize: 11, fontWeight: "700" },
  detectedCode: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: "800",
    marginTop: 2,
  },
  errorBox: {
    backgroundColor: colors.dangerSoft,
    borderRadius: 10,
    marginTop: 10,
    padding: 10,
  },
  errorText: { color: colors.danger, fontSize: 12.5, fontWeight: "700" },
  actions: { flexDirection: "row", gap: 10, marginTop: 18 },
  cancelBtn: {
    alignItems: "center",
    backgroundColor: colors.background,
    borderRadius: 12,
    justifyContent: "center",
    minHeight: 46,
    paddingHorizontal: 16,
  },
  cancelText: { color: colors.muted, fontSize: 14, fontWeight: "700" },
  joinBtn: {
    alignItems: "center",
    backgroundColor: colors.primary,
    borderRadius: 12,
    flex: 1,
    justifyContent: "center",
    minHeight: 46,
  },
  btnDisabled: { opacity: 0.6 },
  joinText: { color: "#FFFFFF", fontSize: 14.5, fontWeight: "800" },
});
