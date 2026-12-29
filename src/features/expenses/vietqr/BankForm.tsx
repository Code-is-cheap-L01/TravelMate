import { useState } from 'react'
import { ScrollView, StyleSheet, Text } from 'react-native'
import { Button, ChoiceChip, TextField } from '../../../shared/pilot'
import { colors, spacing, typography } from '../../../shared/theme'
import { VIETNAM_BANKS, findBankByBin } from './vietqr'

export type Bank = { bankBin: string; accountNumber: string; accountName: string }

export function BankForm({ initial, submitLabel, submit }: {
  initial?: Bank; submitLabel: string; submit: (bank: Bank) => Promise<void>
}) {
  const [bin, setBin] = useState(initial?.bankBin ?? '')
  const [number, setNumber] = useState(initial?.accountNumber ?? '')
  const [name, setName] = useState(initial?.accountName ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const valid = /^[0-9A-Za-z]{4,19}$/.test(number)
  return <>
    <Text style={s.label}>{findBankByBin(bin)?.name ?? 'Chọn ngân hàng nhận'}</Text>
    <ScrollView style={{ flexGrow: 0 }} horizontal contentContainerStyle={s.banks}>
      {VIETNAM_BANKS.map(bank => <ChoiceChip key={bank.bin} label={bank.shortName} onPress={() => setBin(bank.bin)}
        selected={bank.bin === bin} />)}
    </ScrollView>
    <TextField label="Số tài khoản" autoCapitalize="none" autoCorrect={false} value={number} onChangeText={setNumber}
      error={number && !valid ? 'Nhập 4–19 chữ hoặc số, không có khoảng trắng.' : undefined} />
    <TextField label="Tên chủ tài khoản" value={name} maxLength={80} onChangeText={setName} />
    {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    <Button label={submitLabel} loading={busy} disabled={!bin || !valid || !name.trim()} onPress={async () => {
      setBusy(true)
      try { await submit({ bankBin: bin, accountNumber: number, accountName: name.trim() }) }
      catch { setError('Không lưu được thông tin. Vui lòng thử lại.') }
      finally { setBusy(false) }
    }} />
  </>
}

const s = StyleSheet.create({
  label: { ...typography.label, color: colors.ink },
  error: { ...typography.body, color: colors.danger },
  banks: { gap: spacing.sm, padding: spacing.xs },
})
