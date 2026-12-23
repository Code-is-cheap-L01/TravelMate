# Task 3 · Lịch trình cộng tác

## Chạy thử

1. Cài phụ thuộc bằng `pnpm install` và `npm ci --prefix backend`. Làm theo [README](../README.md) để cấu hình backend chính. Chạy `pnpm start:backend` và `pnpm start` trong hai terminal.
2. Dùng hai thiết bị hoặc hai phiên trình duyệt độc lập. Mở **Hồ sơ → Tạo tài khoản khách** ở mỗi phiên. Trên web, tải lại trang sẽ mất phiên khách.
3. Trên máy A, vào **Chuyến đi → Tạo chuyến đi**. Chọn ngày đi và về. Chờ đồng bộ lần đầu rồi vào **Thành viên và mã mời → Tạo mã mời & QR ngay**.
4. Trên máy B, mở **Chuyến đi → Nhập mã mời** và dán mã hoặc đường dẫn. Ứng dụng đã cài đặt có thể mở liên kết `travelmate://join?code=…`. Expo Go có thể dùng cách nhập mã. Mã mời dùng một lần, hết hạn sau 24 giờ. Chỉ chủ chuyến được tạo và thu hồi mã, loại thành viên và chuyển quyền.
5. Chọn cùng chuyến trên hai máy. Thêm hai điểm dừng trong cùng ngày, sửa giờ, kéo thả trong mục **Sắp xếp** và kiểm tra thứ tự trên máy còn lại. **Theo giờ** sắp theo thời gian để xem. **Xếp theo giờ** lưu thứ tự mới cho cả nhóm.
6. Mở **Hành trình trực tiếp**, hoàn thành chặng và ghi chi phí. Kiểm tra số tiền ở Trang chủ và Chi phí. Khi mất mạng, thay đổi được lưu trên máy. Kết nối lại để đồng bộ. Chi phí ghi ở màn hình tổng kết vẫn gắn với điểm dừng.

## Dữ liệu và kết nối

- `src/features/trips/AccountScreen.tsx` quản lý chọn chuyến và biểu mẫu tham gia. `TripDetailScreen.tsx` hiển thị lịch theo ngày, quản lý thành viên và các thao tác với điểm dừng. Biểu mẫu nằm trong `components/`.
- `src/api/trips.ts` dùng API v1 và phiên khách chung. `src/api/realtime.ts` lấy vé dùng một lần, kết nối WebSocket và theo dõi chuyến đang chọn. Khi nhận sự kiện, ứng dụng tải lại dữ liệu qua API. Chạm thanh kết nối để xem trạng thái. Nếu WebSocket gián đoạn, ứng dụng thử kết nối lại và vẫn đồng bộ định kỳ.
- `src/storage/account.ts` và `src/storage/sync.ts` lưu ảnh chụp dữ liệu cùng hàng đợi theo tài khoản. Tạo và chỉnh sửa chuyến, chỉnh sửa điểm dừng, cập nhật trạng thái và ghi chi phí hỗ trợ lưu ngoại tuyến. Cần kết nối để chấp nhận mã mời, quản lý thành viên và đổi thứ tự. Chuyến mới cần đồng bộ trước khi thêm điểm dừng hoặc chi phí.
- Khi có xung đột, xem phiên bản máy chủ trong bảng đồng bộ. Có thể bỏ bản cục bộ hoặc ghi đè khi sửa nếu phiên bản máy chủ vẫn khớp. Nếu sắp xếp bị từ chối, ứng dụng tải lại danh sách để người dùng kiểm tra.
- `src/features/live-trip/AccountLiveTrip.tsx` kết nối Live Trip với dữ liệu thật. Bốn điểm mẫu Đà Lạt và sổ mẫu vẫn tách riêng.

## Kiểm thử

| Lệnh | Phạm vi |
| --- | --- |
| `pnpm test` | Kiểm tra ngày giờ, mã mời, thứ tự, trùng giờ, chi phí và dữ liệu mẫu |
| `pnpm test:api` | Hai tài khoản, lời mời, đồng bộ WebSocket, xung đột, thu hồi quyền và mở lại SQLite |
| `pnpm test:auth:web` | Hai phiên Chrome độc lập, chọn ngày, thêm/sửa/xóa, kéo thả, tham gia qua liên kết, Live Trip, ghi chi phí mất mạng và đồng bộ lại |
| `pnpm backend:test` | Backend chính, migration, quyền truy cập và nghiệp vụ |

Ảnh trong [assets/screenshots/task3](../assets/screenshots/task3/) ghi lại giao diện trước khi tích hợp. Kiểm tra mở liên kết từ camera, GPS và thông báo nền trên bản cài thiết bị.
