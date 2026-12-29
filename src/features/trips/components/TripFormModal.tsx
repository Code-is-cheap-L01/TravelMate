import { SafeAreaView } from "react-native-safe-area-context";
import { AppModal, Button, FormHeader, TextField, Icon } from "../../../shared/pilot";
import { type ComponentRef, useRef, useEffect, useState } from "react";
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
import type { Trip, TripInput } from "../types";
import {
  DEFAULT_TIME_ZONE,
  addDaysToDateOnly,
  formatFullDate,
  getTodayDateOnly,
  getTripTotalDays,
  isValidDateOnly,
  validateTripInput,
} from "../itineraryValidation";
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
  const nameInput = useRef<ComponentRef<typeof TextInput>>(null);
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
      if (check.errors.name) nameInput.current?.focus();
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
      setFormError(err instanceof Error ? err.message : "Không thể lưu chuyến đi.");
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
    <AppModal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safe}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <FormHeader close={onClose} backLabel="Đóng biểu mẫu chuyến đi" title={editingTrip ? "Sửa chuyến đi" : "Tạo chuyến đi"} />

          <ScrollView
            contentContainerStyle={styles.content}
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <TextField label="Tên chuyến đi" ref={nameInput} error={fieldErrors.name}
              value={name}
              onChangeText={(text) => {
                setName(text);
                setFormError(null);
                setFieldErrors((p) => ({ ...p, name: undefined }));
              }}
              placeholder="Đà Lạt mùa hoa"
              placeholderTextColor={colors.muted}
              maxLength={80}
            />

            <Text style={styles.label}>Ngày đi – Ngày về</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Chọn ngày" accessibilityHint={formattedDateRange}
              onPress={() => setShowDatePicker(true)}
              style={({ pressed }) => [
                styles.dateSelectBox,
                pressed && { borderColor: colors.primary },
                (fieldErrors.startDate || fieldErrors.endDate) &&
                  styles.inputError,
              ]}
            >
              <Icon name="date" color={colors.primary} />
              <Text style={styles.dateSelectText}>{formattedDateRange}</Text>
              <Text style={styles.dateSelectHint}>
                {totalDays ? `${totalDays} ngày` : "Chọn ngày"} ›
              </Text>
            </Pressable>
            {fieldErrors.startDate ? (
              <Text accessibilityRole="alert" style={styles.fieldError}>{fieldErrors.startDate}</Text>
            ) : null}
            {fieldErrors.endDate ? (
              <Text accessibilityRole="alert" style={styles.fieldError}>{fieldErrors.endDate}</Text>
            ) : null}

            {formError ? (
              <View style={styles.errorBox}>
                <Text accessibilityRole="alert" style={styles.errorBoxText}>{formError}</Text>
              </View>
            ) : null}

            <Button onPress={() => void handleSave()} loading={submitting} style={{ marginTop: spacing.xl }}
              label={editingTrip ? "Lưu thay đổi" : "Lưu chuyến đi"} />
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
    </AppModal>
  );
}

const styles = StyleSheet.create({
  safe: { backgroundColor: colors.surface, flex: 1 },
  content: { padding: spacing.lg, paddingBottom: spacing.xxxl, maxWidth: 640, width: "100%", alignSelf: "center" },
  label: {
    color: colors.ink,
    ...typography.label,
    marginBottom: spacing.sm,
    marginTop: 18,
  },
  inputError: { borderColor: colors.danger },
  dateSelectBox: {
    alignItems: "center",
    backgroundColor: colors.primarySoft,
    borderColor: colors.primaryBorder,
    borderRadius: radius.md,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 50,
    paddingHorizontal: 14,
  },
  dateSelectText: { flex: 1, paddingHorizontal: spacing.sm, color: colors.ink, ...typography.button },
  dateSelectHint: { maxWidth: "40%", color: colors.primary, ...typography.label },
  fieldError: {
    color: colors.danger,
    ...typography.badge,
    marginTop: 5,
  },
  errorBox: {
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.md,
    marginTop: spacing.lg,
    padding: spacing.md,
  },
  errorBoxText: { color: colors.danger, ...typography.label },
});
