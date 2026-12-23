import { useEffect, useState } from "react";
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
import type { Trip, TripInput } from "../../types/itinerary";
import {
  DEFAULT_TIME_ZONE,
  addDaysToDateOnly,
  formatFullDate,
  getTodayDateOnly,
  getTripTotalDays,
  isValidDateOnly,
  validateTripInput,
} from "../../utils/itineraryValidation";
import { DateRangePickerModal } from "./DateRangePickerModal";

interface TripFormModalProps {
  visible: boolean;
  editingTrip: Trip | null;
  onClose: () => void;
  onSubmit: (input: TripInput) => Promise<void>;
}

export function TripFormModal({
  visible,
  editingTrip,
  onClose,
  onSubmit,
}: TripFormModalProps) {
  const [name, setName] = useState("");
  const [startDate, setStartDate] = useState(getTodayDateOnly());
  const [endDate, setEndDate] = useState(addDaysToDateOnly(getTodayDateOnly(), 2));
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof TripInput, string>>
  >({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!visible) return;
    if (editingTrip) {
      setName(editingTrip.name);
      setStartDate(editingTrip.startDate);
      setEndDate(editingTrip.endDate);
    } else {
      const today = getTodayDateOnly();
      setName("");
      setStartDate(today);
      setEndDate(addDaysToDateOnly(today, 2));
    }
    setFieldErrors({});
    setFormError(null);
    setSubmitting(false);
  }, [visible, editingTrip]);

  async function handleSave() {
    const check = validateTripInput({
      name,
      startDate,
      endDate,
      timeZone: editingTrip?.timeZone || DEFAULT_TIME_ZONE,
    });
    if (!check.valid || !check.normalized) {
      setFieldErrors(check.errors);
      setFormError("Vui lòng kiểm tra lại thông tin chuyến đi.");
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
        const mapped: Partial<Record<keyof TripInput, string>> = {};
        for (const key of ["name", "startDate", "endDate"] as const) {
          if (err.fields[key]?.message) {
            mapped[key] = err.fields[key].message;
          }
        }
        setFieldErrors(mapped);
        setFormError(err.message);
      } else {
        setFormError(
          err instanceof Error ? err.message : "Không thể lưu chuyến đi.",
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  const totalDays =
    isValidDateOnly(startDate) &&
    isValidDateOnly(endDate) &&
    startDate <= endDate
      ? getTripTotalDays(startDate, endDate)
      : null;

  const formattedDateRange =
    isValidDateOnly(startDate) && isValidDateOnly(endDate)
      ? `${formatFullDate(startDate)} – ${formatFullDate(endDate)}`
      : `${startDate} – ${endDate}`;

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
              {editingTrip ? "Sửa chuyến đi" : "Tạo chuyến đi"}
            </Text>
            <View style={styles.headerSpacer} />
          </View>

          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.pageHeading}>
              {editingTrip
                ? "Cập nhật hành trình"
                : "Bắt đầu một hành trình mới"}
            </Text>

            <Text style={styles.label}>Tên chuyến đi</Text>
            <TextInput
              style={[styles.input, fieldErrors.name && styles.inputError]}
              value={name}
              onChangeText={(text) => {
                setName(text);
                setFieldErrors((p) => ({ ...p, name: undefined }));
              }}
              placeholder="Đà Lạt mùa hoa"
              placeholderTextColor={colors.muted}
              maxLength={80}
            />
            {fieldErrors.name ? (
              <Text style={styles.fieldError}>{fieldErrors.name}</Text>
            ) : null}

            <Text style={styles.label}>Ngày đi – Ngày về</Text>
            <Pressable
              onPress={() => setShowDatePicker(true)}
              style={[
                styles.dateSelectBox,
                (fieldErrors.startDate || fieldErrors.endDate) &&
                  styles.inputError,
              ]}
            >
              <Text style={styles.dateSelectText}>{formattedDateRange}</Text>
              <Text style={styles.dateSelectHint}>
                {totalDays ? `${totalDays} ngày` : "Chọn ngày"} ›
              </Text>
            </Pressable>
            {fieldErrors.startDate ? (
              <Text style={styles.fieldError}>{fieldErrors.startDate}</Text>
            ) : null}
            {fieldErrors.endDate ? (
              <Text style={styles.fieldError}>{fieldErrors.endDate}</Text>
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
                  {editingTrip ? "Lưu thay đổi" : "Tạo chuyến đi"}
                </Text>
              )}
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>

      <DateRangePickerModal
        visible={showDatePicker}
        initialStartDate={startDate}
        initialEndDate={endDate}
        onClose={() => setShowDatePicker(false)}
        onConfirm={(nextStart, nextEnd) => {
          setStartDate(nextStart);
          setEndDate(nextEnd);
          setFieldErrors((p) => ({
            ...p,
            startDate: undefined,
            endDate: undefined,
          }));
        }}
      />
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
  pageHeading: {
    color: colors.ink,
    fontSize: 22,
    fontWeight: "900",
    marginBottom: 8,
  },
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
    minHeight: 50,
    paddingHorizontal: 14,
  },
  inputError: { borderColor: colors.danger },
  dateSelectBox: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 50,
    paddingHorizontal: 14,
  },
  dateSelectText: { color: colors.ink, fontSize: 15, fontWeight: "600" },
  dateSelectHint: { color: colors.primary, fontSize: 13, fontWeight: "800" },
  fieldError: {
    color: colors.danger,
    fontSize: 12,
    fontWeight: "600",
    marginTop: 5,
  },
  errorBox: {
    backgroundColor: colors.dangerSoft,
    borderRadius: 12,
    marginTop: 16,
    padding: 12,
  },
  errorBoxText: { color: colors.danger, fontSize: 13, fontWeight: "700" },
  submitBtn: {
    alignItems: "center",
    backgroundColor: colors.primary,
    borderRadius: 14,
    justifyContent: "center",
    marginTop: 28,
    minHeight: 52,
  },
  btnDisabled: { opacity: 0.6 },
  submitText: { color: "#FFFFFF", fontSize: 15.5, fontWeight: "800" },
});
