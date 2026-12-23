import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { colors, spacing, radius, typography } from "../../../shared/theme";
import type {
  ItineraryStop,
  NormalizedStopPayload,
  StopFormInput,
  StopStatus,
  Trip,
} from "../types";
import {
  STOP_STATUS_OPTIONS,
  extractTimeHHmm,
  findTimeConflictStop,
  formatFullDate,
  formatShortDate,
  getDateForTripDay,
  getTripTotalDays,
  validateStopInput,
} from "../itineraryValidation";

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];
const QUICK_SLOTS: Array<{ label: string; hour: number; minute: number }> = [
  { label: "08:00", hour: 8, minute: 0 },
  { label: "10:00", hour: 10, minute: 0 },
  { label: "12:00", hour: 12, minute: 0 },
  { label: "15:00", hour: 15, minute: 0 },
  { label: "18:30", hour: 18, minute: 30 },
];

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

interface StopFormModalProps {
  visible: boolean;
  trip: Trip | null;
  defaultDay: number;
  editingStop: ItineraryStop | null;
  allStops: ItineraryStop[];
  onClose: () => void;
  onSubmit: (payload: NormalizedStopPayload) => Promise<void>;
  onRequestDelete?: (stop: ItineraryStop) => void;
}

export function StopFormModal({
  visible,
  trip,
  defaultDay,
  editingStop,
  allStops,
  onClose,
  onSubmit,
  onRequestDelete,
}: StopFormModalProps) {
  const totalDays = trip ? getTripTotalDays(trip.startDate, trip.endDate) : 1;

  const [latitudeText, setLat] = useState("");
  const [longitudeText, setLng] = useState("");
  const [name, setName] = useState("");
  const [day, setDay] = useState(1);
  const [selectedHour, setSelectedHour] = useState<number | null>(9);
  const [selectedMinute, setSelectedMinute] = useState<number>(0);
  const [timePickerOpen, setTimePickerOpen] = useState(false);
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<StopStatus>("planned");
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof StopFormInput, string>>
  >({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!visible || !trip) return;
    setLat(String(editingStop?.location?.latitude ?? ""));
    setLng(String(editingStop?.location?.longitude ?? ""));
    if (editingStop) {
      setName(editingStop.name);
      setDay(editingStop.day);
      const hhmm = extractTimeHHmm(editingStop.scheduledAt, trip.timeZone);
      if (hhmm) {
        const [h, m] = hhmm.split(":").map(Number);
        setSelectedHour(Number.isFinite(h) ? h : 9);
        setSelectedMinute(Number.isFinite(m) ? m : 0);
      } else {
        setSelectedHour(null);
        setSelectedMinute(0);
      }
      setNote(editingStop.note ?? "");
      setStatus(editingStop.status);
    } else {
      setName("");
      setDay(Math.min(Math.max(1, defaultDay), totalDays));
      setSelectedHour(9);
      setSelectedMinute(0);
      setNote("");
      setStatus("planned");
    }
    setTimePickerOpen(false);
    setFieldErrors({});
    setFormError(null);
    setSubmitting(false);
  }, [visible, editingStop, trip?.id, defaultDay]);

  const timeText =
    selectedHour !== null
      ? `${pad2(selectedHour)}:${pad2(selectedMinute)}`
      : "";

  const overlappingStop = useMemo(() => {
    if (!trip || !timeText) return null;
    return findTimeConflictStop(
      allStops,
      day,
      timeText,
      trip.timeZone,
      editingStop?.id,
    );
  }, [allStops, day, editingStop, timeText, trip]);

  async function handleSave() {
    if (!trip) return;
    const check = validateStopInput(
      {
        name,
        note,
        day,
        timeText,
        latitudeText, longitudeText,
        status,
      },
      trip.startDate,
      totalDays,
      trip.timeZone,
    );

    if (!check.valid || !check.normalized) {
      setFieldErrors(check.errors);
      setFormError("Vui lòng kiểm tra lại thông tin điểm dừng.");
      return;
    }

    setFieldErrors({});
    setFormError(null);
    setSubmitting(true);
    try {
      await onSubmit(check.normalized);
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Không thể lưu điểm dừng.");
    } finally {
      setSubmitting(false);
    }
  }

  const selectedDayDate = trip
    ? formatFullDate(getDateForTripDay(trip.startDate, day))
    : "";

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safe}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View style={styles.header}>
            <Pressable onPress={onClose} style={styles.backBtn}>
              <Text style={styles.backIcon}>‹</Text>
            </Pressable>
            <Text style={styles.headerTitle}>
              {editingStop ? "Sửa điểm dừng" : "Thêm điểm dừng"}
            </Text>
            <View style={styles.headerSpacer} />
          </View>

          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {editingStop ? (
              <View style={styles.editLead}>
                <Text style={styles.editLeadTitle}>{editingStop.name}</Text>
                <Text style={styles.editLeadSub}>
                  Ngày {day} · {selectedDayDate}
                </Text>
              </View>
            ) : null}

            <Text style={styles.label}>Tên địa điểm</Text>
            <TextInput
              style={[styles.input, fieldErrors.name && styles.inputError]}
              value={name}
              onChangeText={(text) => {
                setName(text);
                setFieldErrors((p) => ({ ...p, name: undefined }));
              }}
              placeholder="Tiệm cà phê Túi Mơ To"
              placeholderTextColor={colors.muted}
              maxLength={120}
            />
            {fieldErrors.name ? (
              <Text style={styles.fieldError}>{fieldErrors.name}</Text>
            ) : null}

            <Text style={styles.label}>Ngày tham quan</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.chipRow}>
                {Array.from({ length: totalDays }, (_, idx) => idx + 1).map(
                  (d) => {
                    const active = day === d;
                    const shortDate = trip
                      ? formatShortDate(getDateForTripDay(trip.startDate, d))
                      : "";
                    return (
                      <Pressable
                        key={d}
                        onPress={() => {
                          setDay(d);
                          setFieldErrors((p) => ({ ...p, day: undefined }));
                        }}
                        style={[styles.chip, active && styles.chipActive]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            active && styles.chipTextActive,
                          ]}
                        >
                          Ngày {d} · {shortDate}
                        </Text>
                      </Pressable>
                    );
                  },
                )}
              </View>
            </ScrollView>
            {fieldErrors.day ? (
              <Text style={styles.fieldError}>{fieldErrors.day}</Text>
            ) : null}

            {/* Visual Time Selector */}
            <Text style={styles.label}>Giờ dự kiến</Text>
            <View style={styles.timeSummaryBox}>
              <Pressable
                onPress={() => {
                  if (selectedHour === null) {
                    setSelectedHour(9);
                    setSelectedMinute(0);
                  }
                  setTimePickerOpen((v) => !v);
                }}
                style={styles.timeSummaryMain}
              >
                <Text
                  style={[
                    styles.timeSummaryValue,
                    selectedHour === null && styles.timeSummaryPlaceholder,
                  ]}
                >
                  {timeText || "Chưa chọn giờ"}
                </Text>
                <Text style={styles.timeToggleHint}>
                  {timePickerOpen ? "Thu gọn ▲" : "Chọn giờ ▼"}
                </Text>
              </Pressable>

              {selectedHour !== null ? (
                <Pressable
                  onPress={() => {
                    setSelectedHour(null);
                    setTimePickerOpen(false);
                  }}
                  style={styles.clearTimeBtn}
                >
                  <Text style={styles.clearTimeText}>Bỏ giờ</Text>
                </Pressable>
              ) : null}
            </View>

            {/* Quick time slots */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ marginTop: spacing.sm }}
            >
              <View style={styles.chipRow}>
                {QUICK_SLOTS.map((slot) => {
                  const active =
                    selectedHour === slot.hour &&
                    selectedMinute === slot.minute;
                  return (
                    <Pressable
                      key={slot.label}
                      onPress={() => {
                        setSelectedHour(slot.hour);
                        setSelectedMinute(slot.minute);
                      }}
                      style={[
                        styles.quickTimeChip,
                        active && styles.quickTimeChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.quickTimeText,
                          active && styles.quickTimeTextActive,
                        ]}
                      >
                        {slot.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>

            {/* Interactive Hour + Minute Wheel Columns */}
            {timePickerOpen ? (
              <View style={styles.pickerPanel}>
                <View style={styles.pickerCol}>
                  <Text style={styles.pickerColTitle}>Giờ</Text>
                  <ScrollView
                    style={styles.pickerScroll}
                    nestedScrollEnabled
                    showsVerticalScrollIndicator={false}
                  >
                    {HOURS.map((h) => {
                      const active = selectedHour === h;
                      return (
                        <Pressable
                          key={h}
                          onPress={() => setSelectedHour(h)}
                          style={[
                            styles.pickerItem,
                            active && styles.pickerItemActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.pickerItemText,
                              active && styles.pickerItemTextActive,
                            ]}
                          >
                            {pad2(h)}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>

                <Text style={styles.pickerColon}>:</Text>

                <View style={styles.pickerCol}>
                  <Text style={styles.pickerColTitle}>Phút</Text>
                  <ScrollView
                    style={styles.pickerScroll}
                    nestedScrollEnabled
                    showsVerticalScrollIndicator={false}
                  >
                    {MINUTES.map((m) => {
                      const active =
                        selectedHour !== null && selectedMinute === m;
                      return (
                        <Pressable
                          key={m}
                          onPress={() => {
                            if (selectedHour === null) setSelectedHour(9);
                            setSelectedMinute(m);
                          }}
                          style={[
                            styles.pickerItem,
                            active && styles.pickerItemActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.pickerItemText,
                              active && styles.pickerItemTextActive,
                            ]}
                          >
                            {pad2(m)}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>
              </View>
            ) : null}

            <Text style={styles.label}>Tọa độ bản đồ (tùy chọn)</Text>
            <TextInput style={styles.input} placeholder="Vĩ độ" accessibilityLabel="Vĩ độ" value={latitudeText} onChangeText={setLat} />
            <TextInput style={styles.input} placeholder="Kinh độ" accessibilityLabel="Kinh độ" value={longitudeText} onChangeText={setLng} />
            {!!(fieldErrors.latitudeText || fieldErrors.longitudeText) && <Text style={styles.fieldError}>{fieldErrors.latitudeText || fieldErrors.longitudeText}</Text>}
            <Text style={styles.label}>Ghi chú</Text>
            <TextInput
              style={[
                styles.input,
                styles.noteInput,
                fieldErrors.note && styles.inputError,
              ]}
              value={note}
              onChangeText={(text) => {
                setNote(text);
                setFieldErrors((p) => ({ ...p, note: undefined }));
              }}
              placeholder="Chọn bàn ngoài trời, chụp ảnh..."
              placeholderTextColor={colors.muted}
              multiline
              maxLength={2000}
            />
            {fieldErrors.note ? (
              <Text style={styles.fieldError}>{fieldErrors.note}</Text>
            ) : null}

            <Text style={styles.label}>Trạng thái</Text>
            <View style={styles.wrapRow}>
              {STOP_STATUS_OPTIONS.map((opt) => {
                const active = status === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => setStatus(opt.value)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        active && styles.chipTextActive,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {overlappingStop ? (
              <View style={styles.overlapBox}>
                <Text style={styles.overlapTitle}>Thời gian bị trùng</Text>
                <Text style={styles.overlapBody}>
                  Trùng giờ với {overlappingStop.name} lúc {timeText}. Bạn có
                  thể chọn giờ khác nếu cần.
                </Text>
              </View>
            ) : null}

            {formError ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorBoxText}>{formError}</Text>
              </View>
            ) : null}

            <Pressable
              onPress={() => void handleSave()}
              disabled={submitting}
              style={[styles.submitBtn, submitting && styles.btnDisabled]}
            >
              {submitting ? (
                <ActivityIndicator color={colors.onPrimary} size="small" />
              ) : (
                <Text style={styles.submitText}>
                  {editingStop ? "Lưu thay đổi" : "Thêm điểm dừng"}
                </Text>
              )}
            </Pressable>

            {editingStop && onRequestDelete ? (
              <Pressable
                onPress={() => {
                  onClose();
                  onRequestDelete(editingStop);
                }}
                disabled={submitting}
                style={styles.deleteBtn}
              >
                <Text style={styles.deleteBtnText}>Xóa điểm dừng</Text>
              </Pressable>
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { backgroundColor: colors.surface, flex: 1 },
  header: {
    alignItems: "center",
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: spacing.md,
  },
  backBtn: {
    alignItems: "center",
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  backIcon: {
    color: colors.primary,
    ...typography.headline,
    marginTop: -2,
  },
  headerTitle: { color: colors.ink, ...typography.section },
  headerSpacer: { width: 36 },
  content: { padding: 22, paddingBottom: 36 },
  editLead: { marginBottom: 6 },
  editLeadTitle: { color: colors.ink, ...typography.title },
  editLeadSub: { color: colors.muted, ...typography.body, marginTop: 3 },
  label: {
    color: colors.ink,
    ...typography.label,
    marginBottom: spacing.sm,
    marginTop: 18,
  },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.ink,
    ...typography.body,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  noteInput: { minHeight: 76, textAlignVertical: "top" },
  inputError: { borderColor: colors.danger },
  fieldError: {
    color: colors.danger,
    ...typography.badge,
    marginTop: 5,
  },
  chipRow: { flexDirection: "row", gap: spacing.sm, paddingVertical: 2 },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  chip: {
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: spacing.sm,
  },
  chipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  chipText: { color: colors.ink, ...typography.label },
  chipTextActive: { color: colors.primaryDark },
  timeSummaryBox: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    flexDirection: "row",
    minHeight: 50,
    paddingLeft: 14,
    paddingRight: spacing.sm,
  },
  timeSummaryMain: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 10,
  },
  timeSummaryValue: { color: colors.ink, ...typography.section },
  timeSummaryPlaceholder: {
    color: colors.muted,
    ...typography.label,
  },
  timeToggleHint: { color: colors.primary, ...typography.label },
  clearTimeBtn: {
    backgroundColor: colors.background,
    borderRadius: radius.sm,
    marginLeft: spacing.sm,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  clearTimeText: { color: colors.muted, ...typography.badge },
  quickTimeChip: {
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  quickTimeChipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  quickTimeText: { color: colors.muted, ...typography.badge },
  quickTimeTextActive: { color: colors.primaryDark },
  pickerPanel: {
    alignItems: "center",
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    marginTop: 10,
    padding: spacing.md,
  },
  pickerCol: { flex: 1 },
  pickerColTitle: {
    color: colors.muted,
    ...typography.badge,
    marginBottom: 6,
    textAlign: "center",
  },
  pickerScroll: { maxHeight: 164 },
  pickerItem: {
    alignItems: "center",
    borderRadius: radius.md,
    marginVertical: 2,
    paddingVertical: spacing.sm,
  },
  pickerItemActive: { backgroundColor: colors.primary },
  pickerItemText: { color: colors.ink, ...typography.subtitle },
  pickerItemTextActive: { color: colors.onPrimary, fontFamily: typography.badge.fontFamily },
  pickerColon: {
    color: colors.ink,
    ...typography.title,
    marginTop: 18,
  },
  overlapBox: {
    backgroundColor: colors.warningSoft,
    borderColor: colors.warning,
    borderRadius: radius.md,
    borderWidth: 1,
    marginTop: spacing.lg,
    padding: 13,
  },
  overlapTitle: { color: colors.warning, ...typography.label },
  overlapBody: { color: colors.warning, ...typography.caption, marginTop: 3 },
  errorBox: {
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.md,
    marginTop: 14,
    padding: spacing.md,
  },
  errorBoxText: { color: colors.danger, ...typography.label },
  submitBtn: {
    alignItems: "center",
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    justifyContent: "center",
    marginTop: 22,
    minHeight: 52,
  },
  btnDisabled: { opacity: 0.6 },
  submitText: { color: colors.onPrimary, ...typography.button },
  deleteBtn: {
    alignItems: "center",
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    justifyContent: "center",
    marginTop: 10,
    minHeight: 50,
  },
  deleteBtnText: { color: colors.danger, ...typography.button },
});
