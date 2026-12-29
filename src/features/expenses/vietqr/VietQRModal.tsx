import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AppModal, Button, Page, Card, FormHeader, StatusMessage } from '../../../shared/pilot'
import { colors, spacing, typography } from '../../../shared/theme'
import type { Settlement } from '../../../api/expenses'
import { formatVnd, sanitizeTransferNote } from '../utils/format'
import { BankForm, type Bank } from './BankForm'
import { loadBank } from './bankStorage'
import { buildVietQRPayload, findBankByBin } from './vietqr'
import QRCodeView from './QRCodeView'

export function VietQRModal({ transfer, from, to, recipientUserId, close }: {
  transfer: Settlement['transfers'][number]; from: string; to: string
  recipientUserId?: string; close: () => void
}) {
  const [bank, setBank] = useState<Bank>()
  const [loading, setLoading] = useState(!!recipientUserId)
  const [payload, setPayload] = useState('')
  const description = sanitizeTransferNote(transfer.description, 25)
  useEffect(() => {
    if (!recipientUserId) return
    let active = true
    void loadBank(recipientUserId).then(value => { if (active) setBank(value) })
      .catch(() => undefined).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [recipientUserId])
  return <AppModal visible animationType="slide" onRequestClose={close}>
    <SafeAreaView style={{ flex: 1 }}>
      <FormHeader title="VietQR" close={close} backLabel="Quay lại quyết toán" />
      <Page>
        <Card style={s.stack}>
          <Text style={s.label}>{from} chuyển cho {to}</Text>
          <Text style={s.heading}>{formatVnd(transfer.amountVnd)}</Text>
          <Text style={s.note}>{description}</Text>
        </Card>
        {!payload ? <Card style={s.stack}>
          <Text style={s.note}>Dùng thông tin do {to} cung cấp. Tên nhập ở đây chỉ để đối chiếu, ứng dụng chưa xác minh chủ tài khoản.</Text>
          {loading && <StatusMessage busy message="Đang tải thông tin ngân hàng…" />}
          {!loading && <BankForm initial={bank} submitLabel="Hiện mã QR" submit={async value => {
            const code = buildVietQRPayload({ ...value, amountVnd: transfer.amountVnd, description })
            setBank(value)
            setPayload(code)
          }} />}
        </Card> : bank && <Card style={s.stack}>
          <View style={{ alignItems: 'center' }}><QRCodeView value={payload} targetSize={218} quietZone={4} /></View>
          <Text style={s.label}>{findBankByBin(bank.bankBin)?.name} · {bank.accountNumber}</Text>
          <Text style={s.label}>{bank.accountName}</Text>
          <Text style={s.note}>Kiểm tra người nhận và số tiền trong ứng dụng ngân hàng. Tạo mã không làm thay đổi công nợ.</Text>
          <Button label="Sửa thông tin" variant="secondary" onPress={() => setPayload('')} />
        </Card>}
        <Button label="Đóng VietQR" variant="quiet" onPress={close} />
      </Page>
    </SafeAreaView>
  </AppModal>
}

const s = StyleSheet.create({
  heading: { ...typography.title, color: colors.primaryDark },
  label: { ...typography.label, color: colors.ink },
  note: { ...typography.body, color: colors.muted },
  stack: { gap: spacing.md },
})
