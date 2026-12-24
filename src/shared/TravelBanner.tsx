import Ionicons from '@expo/vector-icons/Ionicons'
import { StyleSheet, Text, View } from 'react-native'
import { colors, radius, spacing, typography } from './theme'

export function TravelBanner({ compact = false }: { compact?: boolean }) {
  return <View style={[s.sky, compact && s.compact]}>
    <View style={s.sun} />
    <View style={[s.hill, s.far]} />
    <View style={[s.hill, s.near]} />
    <View style={s.flight}>
      <Ionicons name="airplane" size={32} color={colors.primaryDark} />
    </View>
    <View style={s.brand}>
      <Ionicons name="navigate-circle" size={26} color={colors.primary} />
      <Text style={s.logo}>Travel<Text style={s.accent}>Mate</Text></Text>
    </View>
  </View>
}

const s = StyleSheet.create({
  sky: { backgroundColor: colors.sky, borderRadius: radius.xl, overflow: 'hidden', height: 208 },
  compact: { height: 150 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, margin: spacing.lg },
  logo: { ...typography.section, color: colors.primaryDark },
  accent: { color: colors.secondary },
  sun: { position: 'absolute', right: '12%', bottom: 31, width: 78, height: 78, borderRadius: 39, backgroundColor: colors.sun },
  flight: { position: 'absolute', right: '41%', bottom: 65, transform: [{rotate: '-22deg'}] },
  hill: { position: 'absolute', width: '125%', height: 160, borderRadius: radius.pill },
  far: { backgroundColor: colors.lagoon, bottom: -106, right: '-25%', transform: [{rotate: '-13deg'}] },
  near: { backgroundColor: colors.primary, bottom: -114, left: '-24%', transform: [{rotate: '12deg'}] },
})
