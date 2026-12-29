import type { PropsWithChildren } from 'react'
import {
  KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View,
  type StyleProp, type ViewStyle,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { pilotTheme as t } from '../pilotTheme'
import { AppModal } from './Motion'
import { Button, IconButton } from './Controls'

export function Page({ children, padded = true, scrollEnabled = true }: PropsWithChildren<{
  padded?: boolean
  scrollEnabled?: boolean
}>) {
  const { width } = useWindowDimensions()
  return <ScrollView style={s.canvas} automaticallyAdjustKeyboardInsets keyboardDismissMode="on-drag"
    keyboardShouldPersistTaps="handled" scrollEnabled={scrollEnabled}
    contentContainerStyle={[s.page, padded && s.padded, padded && width < 360 && s.compact]}>
    {children}
  </ScrollView>
}

export function PageHeading({ eyebrow, title, onProfile }: {
  title: string
  eyebrow: string
  onProfile?: () => void
}) {
  const { width } = useWindowDimensions()
  return <View style={s.heading}>
    <View style={s.copy}>
      {!!eyebrow && <Text style={s.eyebrow}>{eyebrow}</Text>}
      <Text accessibilityRole="header" style={[s.title, width < 360 && s.compactTitle]}>{title}</Text>
    </View>
    {onProfile && <IconButton label="Mở hồ sơ" icon="profile" variant="secondary" onPress={onProfile} />}
  </View>
}

export function SectionTitle({ title, action, onAction }: {
  title: string
  action?: string
  onAction?: () => void
}) {
  return <View style={[s.heading, s.wrap]}>
    <Text accessibilityRole="header" style={s.section}>{title}</Text>
    {action && onAction ? <Button label={action} variant="quiet" onPress={onAction} style={s.link} /> : null}
  </View>
}

export function Card({ children, style, variant = 'standard' }: PropsWithChildren<{
  style?: StyleProp<ViewStyle>
  variant?: keyof typeof t.card
}>) {
  const { background, foreground: _foreground, ...elevation } = t.card[variant]
  return <View style={[s.card, { backgroundColor: background }, elevation, style]}>{children}</View>
}

export function FormHeader({ title, close, backLabel = 'Quay lại' }: {
  title: string
  close: () => void
  backLabel?: string
}) {
  return <View style={s.formHeader}>
    <IconButton icon="back" onPress={close} label={backLabel} />
    <Text accessibilityRole="header" style={s.formTitle}>{title}</Text>
    <View style={{ width: t.layout.minTouchSize }} />
  </View>
}

export function Divider() {
  return <View style={s.divider} />
}

// Visibility, confirmation and dismissal rules stay with the caller.
export function ModalSurface({ visible, onRequestClose, title, children, variant = 'dialog' }: PropsWithChildren<{
  visible: boolean
  onRequestClose: () => void
  title: string
  variant?: 'dialog' | 'sheet'
}>) {
  const sheet = variant === 'sheet'
  return <AppModal animationType={sheet ? 'slide' : 'fade'} transparent visible={visible} onRequestClose={onRequestClose}>
    <SafeAreaView style={s.scrim}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[s.container, sheet ? s.bottom : s.center]}>
        <View accessibilityViewIsModal style={[s.surface, sheet ? s.sheet : s.dialog]}>
          <ScrollView keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
            <Text accessibilityRole="header" style={s.section}>{title}</Text>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </AppModal>
}

const s = StyleSheet.create({
  formHeader: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: t.color.surface,
    paddingHorizontal: t.spacing.sm, paddingVertical: t.spacing.xs,
  },
  formTitle: { ...t.text.sectionTitle, color: t.color.text, flex: 1, textAlign: 'center' },
  canvas: { backgroundColor: t.color.canvas },
  page: {
    width: '100%', maxWidth: t.layout.maxContentWidth, alignSelf: 'center',
    flexGrow: 1, gap: t.layout.sectionGap,
  },
  padded: { padding: t.layout.screenMargin, paddingBottom: t.spacing.xxxl },
  compact: { paddingHorizontal: t.layout.compactMargin },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.layout.inlineGap },
  copy: { flex: 1, gap: t.spacing.xs },
  eyebrow: { ...t.text.label, color: t.color.supporting },
  title: { ...t.text.screenTitle, color: t.color.text },
  compactTitle: { fontSize: 20, lineHeight: 28 },
  wrap: { flexWrap: 'wrap' },
  section: { ...t.text.sectionTitle, color: t.color.text, flexShrink: 1 },
  link: { minHeight: t.layout.minTouchSize, paddingHorizontal: t.spacing.sm, maxWidth: '100%' },
  card: { borderRadius: t.radius.card, padding: t.layout.cardPadding, gap: t.layout.itemGap },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: t.color.divider },
  scrim: { flex: 1, backgroundColor: t.color.scrim },
  container: { flex: 1, alignItems: 'center' },
  center: { justifyContent: 'center', padding: t.layout.screenMargin },
  bottom: { justifyContent: 'flex-end' },
  surface: { width: '100%', maxHeight: '100%', backgroundColor: t.color.surface, overflow: 'hidden' },
  dialog: { maxWidth: 440, borderRadius: t.radius.card },
  sheet: { maxWidth: t.layout.maxContentWidth, borderTopLeftRadius: t.radius.sheet, borderTopRightRadius: t.radius.sheet },
  content: { padding: t.spacing.xl, gap: t.layout.itemGap },
})
