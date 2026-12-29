import { track, reportFailure } from "../../monitoring/metrics";
import { AppModal, Button, ChoiceChip, Icon, TextField } from "../../shared/pilot";
import { SafeAreaView } from "react-native-safe-area-context";
import { useEffect, useState, useMemo, useRef } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";
import { colors, spacing, radius, typography } from "../../shared/theme";
import { formatVnd } from "./utils/format";
import { splitEquallyVnd } from "./utils/splitExpense";

const QUICK_AMOUNTS = [50000, 100000, 200000, 500000];

export default function ExpenseBottomSheet({
  visible,
  activity,
  members,
  defaultPayerId,
  onClose,
  onSave,
}) {
  const activeMembers = useMemo(
    () => (members || []).filter((m) => m.isActive),
    [members],
  );

  const [title, setTitle] = useState("");
  const [amountText, setAmountText] = useState("");
  const [payerId, setPayerId] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [openedAtMs, setOpenedAtMs] = useState(0);
  const initialized = useRef(false);
  const submitting = useRef(false);
  const amountInput = useRef(null);
  const titleInput = useRef(null);
  const scroll = useRef(null);
  const amountBottom = useRef(0);
  const [error, setError] = useState(null);

  useEffect(() => {
    // Background sync refreshes members while this form is open.
    if (!visible) {
      initialized.current = false;
      return;
    }
    if (initialized.current || !activeMembers.length) return;
    initialized.current = true;
    const now = Date.now();
    setOpenedAtMs(now);
    track("expense_form_opened");
    setTitle(activity ? activity.name : "");
    setAmountText("");
    setError(null);
    setSelectedIds(activeMembers.map((m) => m.id));
    setPayerId(
      defaultPayerId && activeMembers.some((m) => m.id === defaultPayerId)
        ? defaultPayerId
        : activeMembers[0]?.id || "",
    );
  }, [visible, activity, activeMembers, defaultPayerId]);

  const parsedAmount = parseInt(amountText.replace(/\D/g, ""), 10) || 0;

  const previewText = useMemo(() => {
    if (parsedAmount <= 0 || selectedIds.length === 0) return "";
    try {
      const splits = splitEquallyVnd(parsedAmount, selectedIds);
      const min = Math.min(...splits.map((s) => s.amountVnd));
      const max = Math.max(...splits.map((s) => s.amountVnd));
      if (min === max) {
        return `Chia đều ${selectedIds.length} người: ${formatVnd(min)}/người`;
      }
      return `Chia đều ${selectedIds.length} người: ${formatVnd(min)}–${formatVnd(max)} (tự cộng +1đ dư)`;
    } catch {
      return "";
    }
  }, [parsedAmount, selectedIds]);

  function toggleMember(id) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
    setError(null);
  }

  function handleAddQuickAmount(val) {
    setAmountText(String(val));
    setError(null);
  }

  function handlePlus50k() {
    const next = parsedAmount + 50000;
    setAmountText(String(next));
    setError(null);
  }

  const [saving, setSaving] = useState(false);
  async function handleSubmit() {
    if (submitting.current) return;
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError({ field: "title", message: "Vui lòng nhập tên khoản chi." });
      titleInput.current?.focus();
      return;
    }
    if (!Number.isSafeInteger(parsedAmount) || parsedAmount <= 0) {
      setError({ field: "amount", message: "Vui lòng nhập số tiền lớn hơn 0đ." });
      amountInput.current?.focus();
      return;
    }
    if (!payerId) {
      setError({ message: "Vui lòng chọn người trả tiền." });
      return;
    }
    if (selectedIds.length === 0) {
      setError({ message: "Chọn ít nhất 1 thành viên cùng chia." });
      return;
    }

    const durationMs = Date.now() - (openedAtMs || Date.now());
    const splits = splitEquallyVnd(parsedAmount, selectedIds);

    submitting.current = true;
    setSaving(true);
    try {
      await onSave({
        activityId: activity?.id || null,
        activityName: activity?.name || "",
        title: cleanTitle,
        amountVnd: parsedAmount,
        payerMemberId: payerId,
        splits,
        entryDurationMs: durationMs,
      });
      const elapsed = Date.now() - (openedAtMs || Date.now());
      track("expense_saved", { duration_ms: elapsed, within_10_seconds: elapsed <= 10000 ? 1 : 0 });
    } catch {
      track("expense_save_failed");
      reportFailure("EXPENSE_SAVE_FAILED");
      setError({ message: "Không lưu được khoản chi. Vui lòng thử lại." });
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }


  return (
    <AppModal
      visible={visible}
      transparent
      animationType="slide"
      onShow={Platform.OS === "android" ? () => amountInput.current?.focus() : undefined}
      onRequestClose={() => { if (!saving) onClose(); }}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <TouchableOpacity
          accessible={false}
          style={styles.backdrop}
          activeOpacity={1}
          disabled={saving} onPress={onClose}
        />
        <SafeAreaView edges={["left", "right", "bottom"]} style={styles.sheet}>
          <View style={styles.handle} />

          <ScrollView
            ref={scroll}
            onLayout={({ nativeEvent: { layout } }) => {
              // Android can scroll past the sheet title when the keyboard resizes the modal.
              if (Platform.OS === "android" && amountInput.current?.isFocused() &&
                  amountBottom.current > 0 && amountBottom.current <= layout.height) {
                scroll.current?.scrollTo({ y: 0, animated: false });
              }
            }}
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: spacing.xs, paddingVertical: spacing.sm }}
          >
            <View style={styles.headerRow}>
              <Icon name="expenses" color={colors.primary} size="navigation" />
              <View style={{ flex: 1 }}>
                <Text accessibilityRole="header" style={styles.title}>Ghi chi phí nhanh</Text>
                {activity ? (
                  <Text style={styles.contextBadge} numberOfLines={2}>
                    Điểm dừng: {activity.name}
                  </Text>
                ) : (
                  <Text style={styles.contextBadge}>
                    Chi phí chung của chuyến đi
                  </Text>
                )}
              </View>
            </View>

            <View style={styles.amountField} onLayout={({ nativeEvent: { layout } }) => {
              amountBottom.current = layout.y + layout.height;
            }}>
              <TextField label="Số tiền (VND)" ref={amountInput}
                error={error?.field === "amount" ? error.message : undefined}
                returnKeyType="next" submitBehavior="submit"
                onSubmitEditing={() => titleInput.current?.focus()}
                style={styles.amountInput}
                value={
                  amountText
                    ? parsedAmount
                        .toString()
                        .replace(/\B(?=(\d{3})+(?!\d))/g, ".")
                    : ""
                }
                onChangeText={(t) => {
                  setAmountText(t.replace(/\D/g, ""));
                  setError(null);
                }}
                keyboardType="numeric"
                placeholder="Số tiền (VND)"
                placeholderTextColor={colors.subtle}
                autoFocus={Platform.OS !== "android"}
              />
            </View>

            <View style={styles.quickRow}>
              {QUICK_AMOUNTS.map((val) => (
                <TouchableOpacity
                  key={val} accessibilityRole="button" accessibilityLabel={formatVnd(val)}
                  style={styles.quickBtn}
                  onPress={() => handleAddQuickAmount(val)}
                >
                  <Text style={styles.quickBtnText}>{val / 1000}k</Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity
                accessibilityRole="button" accessibilityLabel="Cộng 50.000 đồng"
                style={[styles.quickBtn, styles.quickBtnPlus]}
                onPress={handlePlus50k}
              >
                <Text style={[styles.quickBtnText, { color: colors.primary }]}>
                  +50k
                </Text>
              </TouchableOpacity>
            </View>

            <TextField label="Tên khoản chi" ref={titleInput}
              error={error?.field === "title" ? error.message : undefined}
              value={title}
              onChangeText={(t) => {
                setTitle(t);
                setError(null);
              }}
              placeholder="Ví dụ: Cơm trưa, Gửi xe..."
              placeholderTextColor={colors.subtle}
            />

            <Text style={styles.label}>Người trả tiền</Text>
            <View style={styles.chipWrap}>
              {activeMembers.map((m) => {
                const active = payerId === m.id;
                return (
                  <ChoiceChip key={m.id} label={m.name} selected={active}
                    style={styles.member} onPress={() => { setPayerId(m.id); setError(null); }} />
                );
              })}
            </View>

            <Text style={styles.label}>
              Chia cho {selectedIds.length}/{activeMembers.length} người
            </Text>
            <View style={styles.chipWrap}>
              {activeMembers.map((m) => {
                const selected = selectedIds.includes(m.id);
                return (
                  <ChoiceChip key={m.id} label={m.name} selected={selected}
                    style={styles.member} onPress={() => toggleMember(m.id)} />
                );
              })}
            </View>

            {previewText ? (
              <View style={styles.previewBox}>
                <Text accessibilityLiveRegion="polite" style={styles.previewText}>{previewText}</Text>
              </View>
            ) : null}

            {error && !error.field && (
              <Text accessibilityRole="alert" style={styles.errorText}
                onLayout={() => scroll.current?.scrollToEnd({ animated: false })}>
                {error.message}
              </Text>
            )}

          </ScrollView>
          <View style={styles.footerRow}>
            <Button label="Đóng" variant="secondary" disabled={saving} onPress={onClose} style={styles.close} />
            <Button label="Lưu chi phí" loading={saving} onPress={handleSubmit} style={styles.save} />
          </View>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.scrim,
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    width: "100%", maxWidth: 600, alignSelf: "center",
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    maxHeight: "94%",
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.handle,
    alignSelf: "center",
    marginBottom: spacing.md,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  title: {
    ...typography.section,
    color: colors.ink,
  },
  contextBadge: {
    ...typography.badge,
    color: colors.primary,
    marginTop: spacing.xxs,
  },
  label: {
    ...typography.label,
    color: colors.ink,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  amountField: { marginBottom: spacing.xs },
  member: { maxWidth: "100%" },
  amountInput: {
    ...typography.title, fontVariant: ["tabular-nums"],
    color: colors.primary,
  },
  quickRow: {
    flexWrap: "wrap", marginBottom: spacing.md,
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  quickBtn: {
    flexGrow: 1, minWidth: 44, minHeight: 44, justifyContent: "center",
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    alignItems: "center",
  },
  quickBtnPlus: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primaryBorder,
  },
  quickBtnText: {
    ...typography.badge,
    color: colors.ink,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  previewBox: {
    marginTop: spacing.md,
    backgroundColor: colors.secondarySoft,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  previewText: {
    color: colors.secondary,
    ...typography.label,
    textAlign: "center",
  },
  errorText: {
    color: colors.danger,
    ...typography.label,
    marginTop: spacing.sm,
  },
  close: { flex: 1, paddingHorizontal: spacing.sm },
  save: { flex: 2, paddingHorizontal: spacing.sm },
  footerRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
});
