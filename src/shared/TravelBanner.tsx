import Ionicons from '@expo/vector-icons/Ionicons'
import { Image, StyleSheet, Text, View } from 'react-native'
import { pilotTheme as t } from './pilotTheme'

export function TravelBanner({ compact = false }: { compact?: boolean }) {
  return <View style={s.banner}>
    <View style={s.brand}>
      <Ionicons accessible={false} name="navigate-circle" size={32} color={t.color.action} />
      <Text style={s.wordmark}>Travel<Text style={s.accent}>Mate</Text></Text>
    </View>
    {!compact && <Image accessible={false} source={require('../../assets/travel-coast.jpg')}
      resizeMode="cover" style={s.cover} />}
  </View>
}

const s = StyleSheet.create({
  banner: { gap: t.spacing.lg },
  brand: { flexDirection: 'row', gap: t.spacing.xs, alignItems: 'center', justifyContent: 'center' },
  wordmark: { ...t.text.screenTitle, color: t.color.actionPressed },
  accent: { color: t.color.accentDark },
  cover: { width: '100%', height: 192, borderRadius: t.radius.card, backgroundColor: t.color.accentTint },
})
