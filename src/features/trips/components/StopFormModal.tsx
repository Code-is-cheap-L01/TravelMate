import { SafeAreaView } from "react-native-safe-area-context";
import { AppModal, Button, FormHeader, ChoiceChip, TextField } from "../../../shared/pilot";
import { LocationPicker } from "./LocationPicker";
import { type ComponentRef, useRef, useEffect, useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  type TextInput,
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

function TimeColumn({ unit, values, selected, onSelect }: {
  unit: "Giờ" | "Phút";
  values: number[];
  selected: number | null;
  onSelect: (value: number) => void;
}) {
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const offsets = useRef(new Map<number, number>());
  function reveal(value: number | null) {
    if (value === null) return;
    const y = offsets.current.get(value);
    if (y !== undefined) list.current?.scrollTo({ y, animated: false });
  }
  useEffect(() => { reveal(selected); }, [selected]);

  return (
    <View style={styles.pickerCol}>
      <Text style={styles.pickerColTitle}>{unit}</Text>
      <ScrollView ref={list} style={styles.pickerScroll} nestedScrollEnabled
        keyboardShouldPersistTaps="handled" onContentSizeChange={() => reveal(selected)}>
        {values.map(value => {
          const active = value === selected;
          return (
            <Pressable key={value} accessibilityRole="button"
              accessibilityLabel={pad2(value) + " " + unit.toLowerCase()}
              {...(Platform.OS === "web" ? { "aria-pressed": active } : { "aria-selected": active })}
              onLayout={({ nativeEvent: { layout } }) => {
                // Keep the previous option visible even when system text size changes.
                offsets.current.set(value, Math.max(0, layout.y - layout.height));
                if (active) reveal(value);
              }}
              onPress={() => onSelect(value)}
              style={({ pressed }) => [
                styles.pickerItem, pressed && styles.pressed, active && styles.pickerItemActive,
              ]}>
              <Text style={[styles.pickerItemText, active && styles.pickerItemTextActive]}>
                {pad2(value)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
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
  const nameInput = useRef<ComponentRef<typeof TextInput>>(null);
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
      if (check.errors.name) nameInput.current?.focus();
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
    <AppModal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safe}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <FormHeader close={onClose} title={editingStop ? "Sửa điểm dừng" : "Thêm điểm dừng"} />

          <ScrollView
            contentContainerStyle={styles.content}
            keyboardDismissMode="on-drag"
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

            <TextField label="Tên địa điểm" ref={nameInput} error={fieldErrors.name}
              value={name}
              onChangeText={(text) => {
                setName(text);
                setFormError(null);
                setFieldErrors((p) => ({ ...p, name: undefined }));
              }}
              placeholder="Tiệm cà phê Túi Mơ To"
              placeholderTextColor={colors.muted}
              maxLength={120}
            />

            <LocationPicker name={name} point={latitudeText && longitudeText
              ? { latitude: Number(latitudeText), longitude: Number(longitudeText) } : null}
              onChange={point => {
                setLat(point ? String(point.latitude) : "");
                setLng(point ? String(point.longitude) : "");
              }} />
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
                      <ChoiceChip key={d} selected={active} label={'Ngày ' + d + ' · ' + shortDate}
                        onPress={() => {
                          setDay(d);
                          setFieldErrors((p) => ({ ...p, day: undefined }));
                        }} />
                    );
                  },
                )}
              </View>
            </ScrollView>
            {fieldErrors.day ? (
              <Text accessibilityRole="alert" style={styles.fieldError}>{fieldErrors.day}</Text>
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
                accessibilityRole="button" aria-expanded={timePickerOpen}
                style={({ pressed }) => [styles.timeSummaryMain, pressed && styles.pressed]}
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
                  accessibilityRole="button" style={({ pressed }) => [styles.clearTimeBtn, pressed && styles.pressed]}
                >
                  <Text style={styles.clearTimeText}>Bỏ giờ</Text>
                </Pressable>
              ) : null}
            </View>

            <View style={[styles.wrapRow, { marginTop: spacing.sm }]}>
              {QUICK_SLOTS.map((slot) => (
                <ChoiceChip key={slot.label} label={slot.label}
                  selected={selectedHour === slot.hour && selectedMinute === slot.minute}
                  onPress={() => {
                    setSelectedHour(slot.hour);
                    setSelectedMinute(slot.minute);
                  }} />
              ))}
            </View>

            {/* Interactive Hour + Minute Wheel Columns */}
            {timePickerOpen ? (
              <View style={styles.pickerPanel}>
                <TimeColumn unit="Giờ" values={HOURS} selected={selectedHour} onSelect={setSelectedHour} />
                <Text style={styles.pickerColon}>:</Text>
                <TimeColumn unit="Phút" values={MINUTES}
                  selected={selectedHour === null ? null : selectedMinute}
                  onSelect={minute => {
                    if (selectedHour === null) setSelectedHour(9);
                    setSelectedMinute(minute);
                  }} />
              </View>
            ) : null}

            <View style={{ marginTop: spacing.lg }}>
              <TextField label="Ghi chú" error={fieldErrors.note}
                style={styles.noteInput}
                value={note}
                onChangeText={(text) => {
                  setNote(text);
                  setFormError(null);
                  setFieldErrors((p) => ({ ...p, note: undefined }));
                }}
                placeholder="Chọn bàn ngoài trời, chụp ảnh..."
                multiline
                maxLength={2000}
              />
            </View>

            <Text style={styles.label}>Trạng thái</Text>
            <View style={styles.wrapRow}>
              {STOP_STATUS_OPTIONS.map((opt) => {
                const active = status === opt.value;
                return (
                  <ChoiceChip key={opt.value} selected={active} label={opt.label} onPress={() => setStatus(opt.value)} />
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
                <Text accessibilityRole="alert" style={styles.errorBoxText}>{formError}</Text>
              </View>
            ) : null}

            <Button onPress={() => void handleSave()} loading={submitting} style={{ marginTop: spacing.xl }}
              label={editingStop ? "Lưu thay đổi" : "Thêm điểm dừng"} />

            {editingStop && onRequestDelete ? (
              <Button label="Xóa điểm dừng" variant="danger" icon="remove"
                onPress={() => {
                  onClose();
                  onRequestDelete(editingStop);
                }}
                disabled={submitting}
                style={{ marginTop: spacing.sm }} />
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  safe: { backgroundColor: colors.surface, flex: 1 },
  content: { padding: spacing.lg, paddingBottom: spacing.xxxl, maxWidth: 640, width: "100%", alignSelf: "center" },
  editLead: { marginBottom: 6 },
  editLeadTitle: { color: colors.ink, ...typography.title },
  editLeadSub: { color: colors.muted, ...typography.body, marginTop: 3 },
  label: {
    color: colors.ink,
    ...typography.label,
    marginBottom: spacing.sm,
    marginTop: 18,
  },
  noteInput: { minHeight: 76, textAlignVertical: "top" },
  fieldError: {
    color: colors.danger,
    ...typography.badge,
    marginTop: 5,
  },
  chipRow: { flexDirection: "row", gap: spacing.sm, paddingVertical: 2 },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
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
    flexWrap: "wrap", minHeight: 44, gap: spacing.xs,
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 10,
  },
  timeSummaryValue: { flexShrink: 1, color: colors.ink, ...typography.section },
  timeSummaryPlaceholder: {
    color: colors.muted,
    ...typography.label,
  },
  timeToggleHint: { flexShrink: 1, color: colors.primary, ...typography.label },
  pressed: { backgroundColor: colors.primarySoft },
  clearTimeBtn: { minHeight: 44, justifyContent: "center",
    backgroundColor: colors.background,
    borderRadius: radius.sm,
    marginLeft: spacing.sm,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  clearTimeText: { color: colors.muted, ...typography.badge },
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
  pickerItem: { minHeight: 44, justifyContent: "center",
    alignItems: "center",
    borderRadius: radius.md,
    marginVertical: 2,
    paddingVertical: spacing.sm,
  },
  pickerItemActive: { backgroundColor: colors.primary },
  pickerItemText: { color: colors.ink, ...typography.subtitle },
  pickerItemTextActive: { textDecorationLine: "underline", color: colors.onPrimary, fontFamily: typography.badge.fontFamily },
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
});
