import { track, reportFailure } from "../../monitoring/metrics";
import { Button, TextField } from "../../shared/Primitives";
import React, { useEffect, useState, useMemo, useRef } from "react";
import {
  Modal,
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
  const [error, setError] = useState("");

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
    setError("");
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
    setError("");
  }

  function handleAddQuickAmount(val) {
    setAmountText(String(val));
    setError("");
  }

  function handlePlus50k() {
    const next = parsedAmount + 50000;
    setAmountText(String(next));
    setError("");
  }

  const [saving, setSaving] = useState(false);
  async function handleSubmit() {
    if (submitting.current) return;
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError("Vui lòng nhập tên khoản chi.");
      return;
    }
    if (!Number.isSafeInteger(parsedAmount) || parsedAmount <= 0) {
      setError("Vui lòng nhập số tiền lớn hơn 0đ.");
      return;
    }
    if (!payerId) {
      setError("Vui lòng chọn người trả tiền.");
      return;
    }
    if (selectedIds.length === 0) {
      setError("Chọn ít nhất 1 thành viên cùng chia.");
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
      setError("Không lưu được khoản chi. Vui lòng thử lại.");
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }


  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={() => { if (!saving) onClose(); }}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <TouchableOpacity
          style={styles.backdrop}
          activeOpacity={1}
          disabled={saving} onPress={onClose}
        />
        <View style={styles.sheet}>
          <View style={styles.handle} />

          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Ghi chi phí nhanh</Text>
              {activity ? (
                <Text style={styles.contextBadge} numberOfLines={1}>
                  Điểm dừng: {activity.name}
                </Text>
              ) : (
                <Text style={styles.contextBadge}>
                  Chi phí chung của chuyến đi
                </Text>
              )}
            </View>

          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <TextField label="Tên khoản chi"
              value={title}
              onChangeText={(t) => {
                setTitle(t);
                setError("");
              }}
              placeholder="Ví dụ: Cơm trưa, Gửi xe..."
              placeholderTextColor={colors.subtle}
            />

            <View style={styles.amountField}>
              <TextField label="Số tiền (VND)"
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
                  setError("");
                }}
                keyboardType="numeric"
                placeholder="Số tiền (VND)"
                placeholderTextColor={colors.subtle}
                autoFocus
              />
            </View>

            <View style={styles.quickRow}>
              {QUICK_AMOUNTS.map((val) => (
                <TouchableOpacity
                  key={val}
                  style={styles.quickBtn}
                  onPress={() => handleAddQuickAmount(val)}
                >
                  <Text style={styles.quickBtnText}>{val / 1000}k</Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity
                style={[styles.quickBtn, styles.quickBtnPlus]}
                onPress={handlePlus50k}
              >
                <Text style={[styles.quickBtnText, { color: colors.primary }]}>
                  +50k
                </Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.label}>Người trả tiền</Text>
            <View style={styles.chipWrap}>
              {activeMembers.map((m) => {
                const active = payerId === m.id;
                return (
                  <TouchableOpacity
                    key={m.id}
                    style={[
                      styles.memberChip,
                      active && styles.payerChipActive,
                    ]}
                    onPress={() => setPayerId(m.id)}
                  >
                    <Text
                      style={[
                        styles.chipLabel,
                        active && styles.chipLabelActive,
                      ]}
                    >
                      {m.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.label}>
              Chia cho ({selectedIds.length}/{activeMembers.length} người — mặc
              định chọn hết)
            </Text>
            <View style={styles.chipWrap}>
              {activeMembers.map((m) => {
                const selected = selectedIds.includes(m.id);
                return (
                  <TouchableOpacity
                    key={m.id}
                    style={[
                      styles.memberChip,
                      selected && styles.splitChipActive,
                    ]}
                    onPress={() => toggleMember(m.id)}
                  >
                    <Text
                      style={[
                        styles.chipLabel,
                        selected && styles.chipLabelActive,
                      ]}
                    >
                      {selected ? "✓ " : ""}
                      {m.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {previewText ? (
              <View style={styles.previewBox}>
                <Text style={styles.previewText}>{previewText}</Text>
              </View>
            ) : null}

            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            <View style={styles.footerRow}>
              <Button label="Đóng" variant="secondary" disabled={saving} onPress={onClose} style={{ flex: 1 }} />
              <Button label="Lưu chi phí" loading={saving} onPress={handleSubmit} style={{ flex: 2 }} />
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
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
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
    paddingBottom: Platform.OS === "ios" ? 32 : 20,
    maxHeight: "88%",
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
    alignItems: "flex-start",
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
    ...typography.badge,
    color: colors.muted,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  amountField: { marginTop: spacing.md },
  amountInput: {
    ...typography.title,
    color: colors.primary,
  },
  quickRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  quickBtn: {
    flex: 1,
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
  memberChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  payerChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  splitChipActive: {
    backgroundColor: colors.secondary,
    borderColor: colors.secondary,
  },
  chipLabel: {
    ...typography.label,
    color: colors.ink,
  },
  chipLabelActive: {
    color: colors.onPrimary,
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
  footerRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
});
