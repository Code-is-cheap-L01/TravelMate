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
import { colors } from "../../constants/theme";
import { ItineraryApiError } from "../../services/itineraryApi";
import type {
  ItineraryStop,
  NormalizedStopPayload,
  StopFormInput,
  StopStatus,
  Trip,
} from "../../types/itinerary";
import {
  STOP_STATUS_OPTIONS,
  extractTimeHHmm,
  findTimeConflictStop,
  formatFullDate,
  formatShortDate,
  getDateForTripDay,
  getTripTotalDays,
  validateStopInput,
} from "../../utils/itineraryValidation";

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
  }, [visible, editingStop, trip, defaultDay, totalDays]);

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
        latitudeText: editingStop?.location
          ? String(editingStop.location.latitude)
          : "",
        longitudeText: editingStop?.location
          ? String(editingStop.location.longitude)
          : "",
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
      if (err instanceof ItineraryApiError) {
        const mapped: Partial<Record<keyof StopFormInput, string>> = {};
        if (err.fields.name?.message) mapped.name = err.fields.name.message;
        if (err.fields.note?.message) mapped.note = err.fields.note.message;
        if (err.fields.day?.message) mapped.day = err.fields.day.message;
        if (err.fields.scheduledAt?.message)
          mapped.timeText = err.fields.scheduledAt.message;
        setFieldErrors(mapped);
        setFormError(err.message);
      } else {
        setFormError(
          err instanceof Error ? err.message : "Không thể lưu điểm dừng.",
        );
      }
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
              style={{ marginTop: 8 }}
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
                <ActivityIndicator color="#FFFFFF" size="small" />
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
    paddingVertical: 12,
  },
  backBtn: {
    alignItems: "center",
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  backIcon: {
    color: colors.primary,
    fontSize: 28,
    fontWeight: "600",
    marginTop: -2,
  },
  headerTitle: { color: colors.ink, fontSize: 17, fontWeight: "800" },
  headerSpacer: { width: 36 },
  content: { padding: 22, paddingBottom: 36 },
  editLead: { marginBottom: 6 },
  editLeadTitle: { color: colors.ink, fontSize: 21, fontWeight: "900" },
  editLeadSub: { color: colors.muted, fontSize: 13, marginTop: 3 },
  label: {
    color: colors.ink,
    fontSize: 13.5,
    fontWeight: "700",
    marginBottom: 8,
    marginTop: 18,
  },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 12,
    borderWidth: 1,
    color: colors.ink,
    fontSize: 15,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  noteInput: { minHeight: 76, textAlignVertical: "top" },
  inputError: { borderColor: colors.danger },
  fieldError: {
    color: colors.danger,
    fontSize: 12,
    fontWeight: "600",
    marginTop: 5,
  },
  chipRow: { flexDirection: "row", gap: 8, paddingVertical: 2 },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  chipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  chipText: { color: colors.ink, fontSize: 13, fontWeight: "700" },
  chipTextActive: { color: colors.primaryDark },
  timeSummaryBox: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    minHeight: 50,
    paddingLeft: 14,
    paddingRight: 8,
  },
  timeSummaryMain: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 10,
  },
  timeSummaryValue: { color: colors.ink, fontSize: 17, fontWeight: "800" },
  timeSummaryPlaceholder: {
    color: colors.muted,
    fontSize: 14.5,
    fontWeight: "600",
  },
  timeToggleHint: { color: colors.primary, fontSize: 13, fontWeight: "800" },
  clearTimeBtn: {
    backgroundColor: colors.background,
    borderRadius: 8,
    marginLeft: 8,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  clearTimeText: { color: colors.muted, fontSize: 11.5, fontWeight: "700" },
  quickTimeChip: {
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  quickTimeChipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  quickTimeText: { color: colors.muted, fontSize: 12.5, fontWeight: "700" },
  quickTimeTextActive: { color: colors.primaryDark },
  pickerPanel: {
    alignItems: "center",
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    marginTop: 10,
    padding: 12,
  },
  pickerCol: { flex: 1 },
  pickerColTitle: {
    color: colors.muted,
    fontSize: 11.5,
    fontWeight: "800",
    marginBottom: 6,
    textAlign: "center",
  },
  pickerScroll: { maxHeight: 164 },
  pickerItem: {
    alignItems: "center",
    borderRadius: 10,
    marginVertical: 2,
    paddingVertical: 8,
  },
  pickerItemActive: { backgroundColor: colors.primary },
  pickerItemText: { color: colors.ink, fontSize: 16, fontWeight: "700" },
  pickerItemTextActive: { color: "#FFFFFF", fontWeight: "900" },
  pickerColon: {
    color: colors.ink,
    fontSize: 22,
    fontWeight: "900",
    marginTop: 18,
  },
  overlapBox: {
    backgroundColor: "#FFF3E6",
    borderColor: "#F6C99E",
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 16,
    padding: 13,
  },
  overlapTitle: { color: "#B45309", fontSize: 13, fontWeight: "800" },
  overlapBody: { color: "#9A3412", fontSize: 12.5, lineHeight: 18, marginTop: 3 },
  errorBox: {
    backgroundColor: colors.dangerSoft,
    borderRadius: 12,
    marginTop: 14,
    padding: 12,
  },
  errorBoxText: { color: colors.danger, fontSize: 13, fontWeight: "700" },
  submitBtn: {
    alignItems: "center",
    backgroundColor: colors.primary,
    borderRadius: 14,
    justifyContent: "center",
    marginTop: 22,
    minHeight: 52,
  },
  btnDisabled: { opacity: 0.6 },
  submitText: { color: "#FFFFFF", fontSize: 15.5, fontWeight: "800" },
  deleteBtn: {
    alignItems: "center",
    backgroundColor: colors.primarySoft,
    borderRadius: 14,
    justifyContent: "center",
    marginTop: 10,
    minHeight: 50,
  },
  deleteBtnText: { color: colors.danger, fontSize: 15, fontWeight: "800" },
});
