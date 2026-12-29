import Ionicons from '@expo/vector-icons/Ionicons'
import { useId, useState, type ComponentProps } from 'react'
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native'
import type { StyleProp, TextInputProps, ViewStyle } from 'react-native'
import { pilotTheme as t } from '../pilotTheme'

type IconName = keyof typeof t.icon.names
type ButtonProps = {
  label: string
  onPress: () => void
  disabled?: boolean
  loading?: boolean
  style?: StyleProp<ViewStyle>
  variant?: keyof typeof t.button
  icon?: IconName
}

export function Icon({ name, color, size = 'action' }: {
  name: IconName
  color: string
  size?: keyof typeof t.icon.size
}) {
  return <Ionicons accessible={false} aria-hidden name={t.icon.names[name]} size={t.icon.size[size]} color={color} />
}

type ActionProps = ButtonProps & {
  iconOnly?: boolean
  selected?: boolean
  tab?: boolean
  labelLines?: number
}

// All actions share focus, touch feedback and the same guard against repeat presses.
function Action({ label, onPress, variant = 'primary', disabled, loading, style,
  icon, iconOnly, selected, tab, labelLines }: ActionProps) {
  const [focused, setFocused] = useState(false)
  const blocked = !!(disabled || loading)
  const choice = selected !== undefined
  const base = choice ? t.choice[selected ? 'selected' : 'default'] : t.button[variant]
  const palette = disabled && !loading ? t.disabled : base
  const pressedBackground = choice ? t.color.divider : t.button[variant].pressedBackground
  const border = 'border' in base ? base.border : undefined
  const glyph = selected && !tab ? 'selected' : icon

  return <Pressable accessibilityRole={tab ? 'tab' : 'button'} accessibilityLabel={label}
    aria-busy={!!loading} aria-disabled={blocked}
    {...(Platform.OS === 'web' && !tab ? { 'aria-pressed': selected } : { 'aria-selected': selected })}
    disabled={blocked} onPress={onPress}
    onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
    style={({ pressed }) => [
      s.action, choice && s.choice, iconOnly && s.iconOnly, style,
      { backgroundColor: pressed && !blocked ? pressedBackground : palette.background },
      !tab && border && { borderWidth: 1, borderColor: disabled ? t.color.divider : border },
      tab && [s.tab, selected && s.currentTab, pressed && s.pressedTab],
      focused && !blocked && s.focus,
    ]}>
    {loading ? <ActivityIndicator size="small" color={palette.foreground} /> :
      glyph && <Icon name={glyph} size={choice ? 'inline' : 'action'} color={palette.foreground} />}
    {!iconOnly && <Text numberOfLines={labelLines} style={[choice ? t.text.label : t.text.button, s.label, { color: palette.foreground },
      tab && !selected && s.tabLabel]}>
      {label}
    </Text>}
  </Pressable>
}

export function Button(props: ButtonProps) {
  return <Action {...props} />
}

export function IconButton(props: ButtonProps & { icon: IconName }) {
  return <Action variant="quiet" {...props} iconOnly />
}

export function ChoiceChip(props: Omit<ButtonProps, 'variant'> & { selected: boolean; labelLines?: number }) {
  return <Action {...props} />
}

export function SegmentTabs({ labels, selected, onSelect }: {
  labels: string[]
  selected: number
  onSelect: (index: number) => void
}) {
  const { fontScale } = useWindowDimensions()
  const stacked = fontScale > 1.4
  return <View accessibilityRole="tablist" style={[s.tabs, stacked && s.stacked]}>
    {labels.map((label, index) => <Action key={index} tab label={label} selected={index === selected}
      style={!stacked && s.equalWidth} onPress={() => onSelect(index)} />)}
  </View>
}

type TextFieldProps = TextInputProps & Pick<ComponentProps<typeof TextInput>, 'ref'> & {
  label: string
  error?: string
}

export function TextField({ label, error, onFocus, onBlur, style, ...props }: TextFieldProps) {
  const errorId = useId()
  const [focused, setFocused] = useState(false)
  const disabled = props.editable === false || props.readOnly
  const borderColor = error ? t.field.invalidBorder : focused ? t.field.focusedBorder : t.field.border
  return <View style={s.field}>
    <Text style={s.fieldLabel}>{label}</Text>
    <TextInput accessibilityLabel={label} placeholderTextColor={t.field.placeholder}
      accessibilityHint={error}
      {...(Platform.OS === 'web' && error ? { 'aria-invalid': true, 'aria-describedby': errorId } : {})}
      {...props}
      onFocus={event => { setFocused(true); onFocus?.(event) }}
      onBlur={event => { setFocused(false); onBlur?.(event) }}
      style={[s.input, style, { borderColor }, disabled && s.disabled, focused && !disabled && s.focus]} />
    {!!error && <Text nativeID={errorId} accessibilityRole="alert" style={s.error}>{error}</Text>}
  </View>
}

const s = StyleSheet.create({
  action: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: t.layout.inlineGap, minHeight: t.layout.minControlHeight, minWidth: t.layout.minTouchSize,
    paddingHorizontal: t.spacing.lg, paddingVertical: t.spacing.sm, borderRadius: t.radius.control,
  },
  choice: { minHeight: t.layout.minTouchSize, paddingHorizontal: t.spacing.sm, gap: t.spacing.xs },
  iconOnly: { minHeight: t.layout.minTouchSize, width: t.layout.minTouchSize, paddingHorizontal: 0 },
  label: { flexShrink: 1, textAlign: 'center' },
  tabs: { flexDirection: 'row', backgroundColor: t.color.navigationTint, borderRadius: t.radius.control, padding: t.spacing.xs },
  stacked: { flexDirection: 'column' },
  equalWidth: { flex: 1 },
  tab: {
    borderRadius: t.radius.small, paddingHorizontal: t.spacing.xxs, backgroundColor: 'transparent',
    borderBottomWidth: 2, borderBottomColor: 'transparent',
  },
  currentTab: { backgroundColor: t.color.surface, borderBottomColor: t.color.action },
  pressedTab: { backgroundColor: t.color.divider },
  tabLabel: { color: t.color.supporting },
  focus: { outlineColor: t.focus.color, outlineWidth: t.focus.width, outlineOffset: t.focus.offset, outlineStyle: 'solid' },
  field: { gap: t.layout.inlineGap },
  fieldLabel: { ...t.text.label, color: t.color.text },
  input: {
    ...t.text.body, color: t.field.foreground, backgroundColor: t.field.background,
    minHeight: t.layout.minControlHeight, padding: t.layout.inputPadding,
    borderRadius: t.radius.control, borderWidth: 1,
  },
  disabled: { color: t.disabled.foreground, backgroundColor: t.disabled.background },
  error: { ...t.text.supporting, color: t.feedback.error.foreground },
})
