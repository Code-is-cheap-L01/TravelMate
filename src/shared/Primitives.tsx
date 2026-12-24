import { useState, type PropsWithChildren } from 'react';
import {
  ActivityIndicator,
  Pressable,
  type StyleProp,
  ScrollView,
  useWindowDimensions,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { colors, spacing, radius, typography, controlHeight } from './theme';

type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'quiet' | 'danger';
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  style,
}: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        styles[`button_${variant}`],
        style,
        disabled && !loading && styles.buttonDisabled,
        pressed && !disabled && styles.buttonPressed,
      ]}
    >
      {loading && <ActivityIndicator size="small" color={styles[`buttonText_${variant}`].color} />}
      <Text style={[styles.buttonText, styles[`buttonText_${variant}`]]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function TextField({
  label,
  style,
  error,
  onFocus,
  onBlur,
  ...inputProps
}: TextInputProps & { label: string; error?: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.muted}
        accessibilityLabel={label}
        {...inputProps}
        onFocus={event => { setFocused(true); onFocus?.(event); }}
        onBlur={event => { setFocused(false); onBlur?.(event); }}
        style={[styles.input, style, focused && styles.focused, !!error && styles.invalid]}
      />
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    </View>
  );
}

export function Card({
  children,
  style,
}: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({
  title,
  action,
  onAction,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.sectionHeading}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action && onAction ? (
        <Pressable accessibilityRole="button" style={{ minHeight: 44, justifyContent: "center" }} hitSlop={spacing.xs} onPress={onAction}>
          <Text style={styles.sectionAction}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Page({
  children,
  padded = true,
  scrollEnabled = true,
}: PropsWithChildren<{ padded?: boolean; scrollEnabled?: boolean }>) {
  const { width } = useWindowDimensions();
  return (
    <ScrollView
      automaticallyAdjustKeyboardInsets
      keyboardDismissMode="on-drag"
      scrollEnabled={scrollEnabled}
      contentContainerStyle={[styles.page, width < 360 && styles.compact, !padded && styles.pageUnpadded]}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    padding: spacing.lg,
    paddingBottom: spacing.xxxl,
    gap: spacing.lg,
  },
  compact: { padding: spacing.md, gap: spacing.lg },
  pageUnpadded: {
    padding: 0,
  },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: spacing.lg,
  },
  button: {
    flexDirection: "row",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    borderRadius: radius.md,
    justifyContent: 'center',
    minHeight: controlHeight,
    paddingHorizontal: spacing.lg,
  },
  button_primary: { backgroundColor: colors.primary },
  button_secondary: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primaryBorder,
    borderWidth: 1,
  },
  button_quiet: { backgroundColor: 'transparent' },
  button_danger: { backgroundColor: colors.dangerSoft },
  buttonDisabled: { opacity: 0.5 },
  buttonPressed: { opacity: 0.78 },
  buttonText: { ...typography.button, flexShrink: 1, textAlign: 'center' },
  buttonText_primary: { color: colors.onPrimary },
  buttonText_secondary: { color: colors.primaryDark },
  buttonText_quiet: { color: colors.primaryDark },
  buttonText_danger: { color: colors.danger },
  field: { gap: spacing.sm },
  fieldLabel: { color: colors.ink, ...typography.label },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.ink,
    ...typography.lead,
    minHeight: controlHeight,
    paddingHorizontal: spacing.md,
  },
  focused: { borderColor: colors.primary },
  invalid: { borderColor: colors.danger },
  error: { ...typography.body, backgroundColor: colors.dangerSoft, padding: spacing.sm, borderRadius: radius.sm, color: colors.danger },
  sectionHeading: {
    gap: spacing.sm, flexWrap: "wrap",
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  sectionTitle: { flexShrink: 1, color: colors.ink, ...typography.section },
  sectionAction: { color: colors.primary, ...typography.label },
});
