export const colors = {
  background: '#F5F8FC',
  sky: '#DCF2FF',
  sun: '#FFCB66',
  lagoon: '#19B3A9',
  surface: '#FFFFFF',
  border: '#DCE4F0',
  handle: '#D1D5DB',
  ink: '#132640',
  muted: '#50627A',
  subtle: '#5F6B7C',
  primary: '#0063DF',
  primaryDark: '#0054BE',
  primarySoft: '#EAF2FF',
  primaryBorder: '#D0E3FF',
  onPrimary: '#FFFFFF',
  onPrimaryMuted: '#EAF2FF',
  secondary: '#08796F',
  secondarySoft: '#E6F7F5',
  danger: '#BB2020',
  dangerSoft: '#FEE2E2',
  warning: '#924B09',
  warningSoft: '#FEF3C7',
  success: '#047451',
  successSoft: '#D1FAE5',
  inverse: '#111827',
  code: '#A7F3D0',
  scrim: 'rgba(0,0,0,0.48)',
  highlight: 'rgba(255,255,255,0.22)',
  translucentSurface: 'rgba(255,255,255,0.85)',
} as const

export const spacing = {
  xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32,
} as const

export const radius = { sm: 8, md: 12, lg: 16, xl: 20, pill: 999 } as const
export const controlHeight = 48

export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const

export const typography = {
  display: { fontFamily: fonts.bold, fontSize: 36, lineHeight: 44 },
  headline: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 36 },
  title: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 32 },
  section: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 26 },
  subtitle: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 24 },
  lead: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  button: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 22 },
  body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21 },
  label: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 21 },
  caption: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18 },
  badge: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 18 },
} as const
