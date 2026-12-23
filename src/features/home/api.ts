import { demoRequest } from '../../api'
import { ApiError } from '../../api/client'
import { mapDemoTrip } from './demoTrip'

export async function fetchDemoTrip() {
  try {
    return mapDemoTrip(await demoRequest<Parameters<typeof mapDemoTrip>[0]>('/demo/trip'))
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 404) throw new Error('Không tìm thấy chuyến mẫu. Hãy kiểm tra dữ liệu demo.')
      if (error.status === 0) throw new Error(error.message + ' Kiểm tra mạng và chạy pnpm start:demo trên máy tính.')
    }
    throw error
  }
}
