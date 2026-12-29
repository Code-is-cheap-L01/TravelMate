import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { loadAsync } from 'expo-font'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular'
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold'
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import {
  AvatarGroup, Button, Card, ChoiceChip, Divider, EmptyState, IconButton, ModalSurface, MotionProvider,
  Page, PageHeading, ProgressBar, SectionTitle, SegmentTabs, StatusMessage, StatusTag, TextField,
} from '../../src/shared/pilot'

function ControlsFixture() {
  const [tab, setTab] = useState(0)
  const [selected, setSelected] = useState(false)
  const [value, setValue] = useState('')
  const [overlay, setOverlay] = useState<'dialog' | 'sheet'>()
  const close = () => setOverlay(undefined)
  const forbidden = () => { throw Error('Disabled callback fired') }
  return <SafeAreaProvider>
    <Page>
      <PageHeading title="Bộ điều khiển" eyebrow="Kiểm thử" onProfile={() => setOverlay('sheet')} />
      <Card>
        <SectionTitle title="Tiêu đề tiếng Việt dài trên thiết bị nhỏ" action="Chỉnh sửa" onAction={() => setOverlay('dialog')} />
        <SegmentTabs labels={['Theo chặng', 'Theo giờ', 'Sắp xếp']} selected={tab} onSelect={setTab} />
        <ChoiceChip label="Ngày đầu tiên" selected={selected} onPress={() => setSelected(!selected)} />
        <TextField label="Tên" value={value} onChangeText={setValue} error={!value ? 'Cần nhập tên' : undefined} />
        <Button label="Lưu" icon="add" onPress={() => setOverlay('dialog')} />
        <Button label="Đang lưu" variant="outline" loading onPress={forbidden} />
        <Button label="Xóa" variant="danger" disabled onPress={forbidden} />
        <IconButton label="Trở lại" icon="back" onPress={() => setTab(0)} />
      </Card>
      <Card variant="highlighted">
        <StatusTag label="Hoàn tất" tone="success" />
        <AvatarGroup names={['An', 'Bình', 'Chi', 'Đức']} label="4 người" />
        <Divider />
        <ProgressBar label="Tiến độ" value={2} total={5} />
        <ProgressBar label="Trống" value={0} total={0} />
      </Card>
      <StatusMessage message="Chờ đồng bộ" tone="warning" icon="pending" />
      <StatusMessage message="Đang tải" busy />
      <EmptyState icon="stop" title="Trống" message="Chưa có dữ liệu" />
      <ModalSurface title="Xác nhận" visible={!!overlay} variant={overlay} onRequestClose={close}>
        <Button label="Hủy" variant="secondary" onPress={close} />
      </ModalSurface>
    </Page>
  </SafeAreaProvider>
}

void loadAsync({ ...Ionicons.font, Inter_400Regular, Inter_600SemiBold, Inter_700Bold }).then(() => {
  createRoot(document.getElementById('root')!).render(<MotionProvider><ControlsFixture /></MotionProvider>)
})
