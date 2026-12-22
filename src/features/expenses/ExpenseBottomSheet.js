import React, { useEffect, useState, useMemo, useRef } from "react";
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";
import { COLORS, RADIUS, SPACING } from "../../shared/theme";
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
    } catch {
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
            <Text style={styles.label}>Tên khoản chi</Text>
            <TextInput
              style={styles.input}
              value={title}
              onChangeText={(t) => {
                setTitle(t);
                setError("");
              }}
              placeholder="Ví dụ: Cơm trưa, Gửi xe..."
              placeholderTextColor={COLORS.inkSubtle}
            />

            <Text style={styles.label}>Số tiền (VND)</Text>
            <TextInput
              style={[styles.input, styles.amountInput]}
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
              placeholderTextColor={COLORS.inkSubtle}
              autoFocus
            />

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
                <Text style={[styles.quickBtnText, { color: COLORS.primary }]}>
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
              <TouchableOpacity style={styles.cancelBtn} disabled={saving} onPress={onClose}>
                <Text style={styles.cancelText}>Đóng</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.saveBtn}
                disabled={saving}
                onPress={handleSubmit}
                activeOpacity={0.85}
              >
                <Text style={styles.saveText}>{saving ? "Đang lưu…" : "Lưu chi phí"}</Text>
              </TouchableOpacity>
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
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  sheet: {
    backgroundColor: COLORS.card,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.sm,
    paddingBottom: Platform.OS === "ios" ? 32 : 20,
    maxHeight: "88%",
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#D1D5DB",
    alignSelf: "center",
    marginBottom: SPACING.md,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: SPACING.sm,
  },
  title: {
    fontSize: 19,
    fontWeight: "800",
    color: COLORS.ink,
  },
  contextBadge: {
    fontSize: 12,
    color: COLORS.primary,
    fontWeight: "600",
    marginTop: 2,
  },
  label: {
    fontSize: 12.5,
    fontWeight: "700",
    color: COLORS.inkMuted,
    marginTop: SPACING.md,
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    fontSize: 15,
    color: COLORS.ink,
    backgroundColor: COLORS.surface,
  },
  amountInput: {
    fontSize: 22,
    fontWeight: "800",
    color: COLORS.primary,
  },
  quickRow: {
    flexDirection: "row",
    gap: 6,
    marginTop: 8,
  },
  quickBtn: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 7,
    borderRadius: RADIUS.sm,
    alignItems: "center",
  },
  quickBtnPlus: {
    backgroundColor: COLORS.primaryLight,
    borderColor: COLORS.primarySoft,
  },
  quickBtnText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: COLORS.ink,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  memberChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  payerChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  splitChipActive: {
    backgroundColor: COLORS.secondary,
    borderColor: COLORS.secondary,
  },
  chipLabel: {
    fontSize: 13.5,
    fontWeight: "700",
    color: COLORS.ink,
  },
  chipLabelActive: {
    color: "#FFFFFF",
  },
  previewBox: {
    marginTop: SPACING.md,
    backgroundColor: COLORS.secondaryLight,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
  },
  previewText: {
    color: COLORS.secondary,
    fontSize: 13,
    fontWeight: "700",
    textAlign: "center",
  },
  errorText: {
    color: COLORS.danger,
    fontSize: 13,
    fontWeight: "600",
    marginTop: SPACING.sm,
  },
  footerRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: SPACING.lg,
  },
  cancelBtn: {
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelText: {
    color: COLORS.inkMuted,
    fontWeight: "700",
    fontSize: 14.5,
  },
  saveBtn: {
    flex: 1,
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
    borderRadius: RADIUS.md,
    alignItems: "center",
    justifyContent: "center",
  },
  saveText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 15,
  },
});
