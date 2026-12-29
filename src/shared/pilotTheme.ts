import type Ionicons from '@expo/vector-icons/Ionicons'
import type { TextStyle, ViewStyle } from 'react-native'
import { colors, controlHeight, radius, spacing, typography } from './theme.ts'

// Figma swatches, left to right. Components should use the semantic roles below.
const palette = {
  primary: ['#006FFD', '#1A7EFD', '#348CFD', '#4E9BFE', '#68A9FE',
    '#82B8FE', '#9CC6FE', '#B6D5FF', '#D0E3FF', '#EAF2FF'],
  secondary: ['#0D9488', '#269E95', '#3EA9A2', '#57B3B0', '#6FBEBD',
    '#88C8CA', '#A0D3D7', '#B9DDE5', '#D1E8F2', '#EAF2FF'],
  light: ['#C5C6CC', '#CBCCD2', '#D2D3D7', '#D8D9DD', '#DFDFE3',
    '#E5E6E8', '#ECECEE', '#F2F2F4', '#F9F9F9', '#FFFFFF'],
  dark: ['#1F2024', '#2B2C31', '#38393E', '#44454B', '#515258',
    '#5D5E64', '#6A6B71', '#76777E', '#83848B', '#8F9098'],
  success: ['#298267', '#3AC0A0', '#E7F4E8'],
  warning: ['#E86339', '#FFB37C', '#FFF4E4'],
  error: ['#ED3241', '#FF616D', '#FFE2E5'],
} as const

// Shared semantic colors for the approved light theme.
const color = {
  canvas: '#F8FAFC',
  surface: palette.light[9],
  text: palette.dark[0],
  supporting: palette.dark[4],
  divider: palette.light[5],
  controlBorder: palette.dark[6],
  brand: palette.primary[0],
  action: colors.primary,
  actionPressed: colors.primaryDark,
  onAction: colors.onPrimary,
  actionTint: palette.primary[9],
  navigation: colors.primary,
  navigationTint: palette.primary[9],
  accent: palette.secondary[0],
  accentDark: '#0F766E',
  accentTint: colors.secondarySoft,
  scrim: colors.scrim,
} as const

const feedback = {
  info: { foreground: color.actionPressed, background: color.navigationTint },
  success: { foreground: '#16654E', background: palette.success[2], accent: palette.success[0] },
  warning: { foreground: colors.warning, background: palette.warning[2], accent: palette.warning[0] },
  error: { foreground: '#991B1B', background: palette.error[2], accent: palette.error[0] },
} as const

const text = {
  display: typography.headline,
  screenTitle: typography.title,
  sectionTitle: typography.section,
  cardTitle: typography.subtitle,
  body: typography.lead,
  supporting: typography.body,
  label: typography.label,
  caption: typography.caption,
  button: typography.button,
  amount: { ...typography.section, fontVariant: ['tabular-nums'] },
} satisfies Record<string, TextStyle>

const elevation = {
  flat: { elevation: 0 },
  raised: {
    elevation: 2, shadowColor: color.text, shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 2 }, shadowRadius: 6,
  },
} satisfies Record<string, ViewStyle>

const icons = {
  home: 'home-outline', trips: 'map-outline', expenses: 'wallet-outline',
  profile: 'person-outline', members: 'people-outline', live: 'navigate-outline',
  stop: 'location-outline', date: 'calendar-outline', time: 'time-outline',
  add: 'add', edit: 'create-outline', remove: 'trash-outline', back: 'chevron-back',
  selected: 'checkmark', offline: 'cloud-offline-outline', pending: 'cloud-upload-outline',
  syncing: 'sync-outline', success: 'checkmark-circle-outline', error: 'alert-circle-outline',
  up: 'chevron-up', down: 'chevron-down', forward: 'chevron-forward', archive: 'archive-outline', settings: 'settings-outline',
  bank: 'card-outline', receipt: 'receipt-outline', logout: 'log-out-outline', share: 'share-outline',
  info: 'information-circle-outline', warning: 'warning-outline', search: 'search-outline',
} as const satisfies Record<string, keyof typeof Ionicons.glyphMap>

const neutral = { foreground: color.text, background: color.surface }
const disabled = { foreground: color.supporting, background: color.divider }
const button = {
  primary: { foreground: color.onAction, background: color.action, pressedBackground: color.actionPressed },
  secondary: { foreground: color.actionPressed, background: color.actionTint, pressedBackground: palette.primary[8] },
  outline: { ...neutral, border: color.controlBorder, pressedBackground: color.divider },
  quiet: { foreground: color.navigation, background: color.surface, pressedBackground: color.navigationTint },
  danger: { ...feedback.error, pressedBackground: '#FECACA' },
} as const

export const pilotTheme = {
  palette, color, feedback, text, spacing, elevation,
  progress: { fill: color.accent, track: color.accentTint },
  layout: {
    screenMargin: spacing.lg, compactMargin: spacing.md, maxContentWidth: 640,
    cardPadding: spacing.lg, sectionGap: spacing.xxl, itemGap: spacing.md,
    inlineGap: spacing.sm, inputPadding: spacing.md, navigationGap: spacing.sm,
    minControlHeight: controlHeight, minTouchSize: 44,
  },
  radius: { small: radius.sm, control: radius.md, card: radius.lg, sheet: radius.xl, round: radius.pill },
  icon: { names: icons, size: { inline: 16, action: 20, navigation: 24 } },
  focus: { color: color.navigation, width: 2, offset: 2 },
  disabled,
  button,
  field: {
    ...neutral, border: color.controlBorder, focusedBorder: color.navigation,
    invalidBorder: feedback.error.foreground, placeholder: color.supporting,
  },
  choice: {
    default: { ...neutral, border: color.controlBorder },
    selected: { foreground: color.actionPressed, background: color.actionTint, border: color.action },
  },
  card: {
    standard: { ...neutral, ...elevation.flat },
    highlighted: { foreground: color.accentDark, background: color.accentTint, ...elevation.flat },
    floating: { ...neutral, ...elevation.raised },
  },
} as const
