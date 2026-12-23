# Tài Liệu Kỹ Thuật Task 3 — Module 1 (Lịch Trình Cộng Tác)

> **Issue:** #20 — Task 3: Mobile Dev – Module 1 (Lịch trình cộng tác)  
> **Dự án:** TravelMate (Nhóm Code is cheap)

---

## 1. Mục tiêu

Triển khai hoàn chỉnh luồng lập và quản lý lịch trình nhóm theo thời gian thực cho ứng dụng TravelMate, bao gồm:

1. **Quản lý chuyến đi & Chế độ Khách (Guest Mode):** Tạo/sửa/lưu trữ chuyến đi, chọn khoảng ngày bằng lịch tháng, phân loại chuyến (`Sắp tới`, `Đang diễn ra`, `Đã kết thúc`) và xác thực bằng Guest Token.
2. **Mời thành viên & Phân quyền:** Chủ chuyến đi (`Trưởng đoàn`) tạo mã mời dùng một lần (hết hạn sau 24 giờ), chia sẻ qua **mã QR** hoặc **Deep Link** (`travelmate://join?code=...`), thu hồi mã, trao quyền hoặc loại thành viên; thành viên có thể tham gia bằng mã/link hoặc rời chuyến.
3. **Lịch trình theo ngày & Kéo-thả sắp xếp:** Thêm/sửa/xóa điểm dừng theo từng ngày (`Timeline` & `Lịch theo giờ`), chọn giờ trực quan, cảnh báo trùng giờ, tự động sắp xếp tăng dần theo giờ và **kéo-thả nguyên thẻ** đổi thứ tự thủ công.
4. **Đồng bộ thời gian thực (WebSocket) & Xử lý lỗi:** Kết nối WebSocket trực tiếp từ backend để mọi thay đổi hiển thị tức thời trên máy thành viên khác; giữ cache SQLite khi offline và xử lý rõ lỗi mạng / xung đột phiên bản (`409`).

---

## 2. Kiến trúc Module 1

### Sơ đồ luồng dữ liệu tổng quan

```mermaid
flowchart TD
    UI["UI Screens & Modals (src/components/itinerary/)"] --> Hook["useCollaborativeItinerary.ts"]
    Hook --> Validation["itineraryValidation.ts (Validate / Sort / Deep Link)"]
    Hook --> Storage["itineraryStorage.ts (SQLite Local Cache & Guest Session)"]
    Hook --> ApiClient["itineraryApi.ts (REST /v1 + Bearer + If-Match + Idempotency)"]
    Hook --> WsClient["realtimeClient.ts (WebSocket /v1/realtime)"]

    ApiClient --> Express["Express Backend (backend/src/module1Routes.ts)"]
    WsClient --> WsHub["RealtimeHub RFC 6455 (backend/src/realtime.ts)"]
    Express --> PG["PostgreSQL on Neon (001 + 002 migrations)"]
    Express -->|"broadcastEntityChanged / revokeTripAccess"| WsHub
    WsHub -->|"entity_changed / access_revoked"| WsClient
```

### Cấu trúc mã nguồn Module 1

| Thành phần | Đường dẫn | Vai trò |
| :--- | :--- | :--- |
| Màn hình chính | `src/components/itinerary/ItineraryModuleScreen.tsx` | Guest entry, danh sách chuyến (`Sắp tới`/`Đang diễn ra`/`Đã kết thúc`), chi tiết chuyến (`Tổng quan`/`Lịch trình`), hộp thoại xóa điểm dừng |
| Tạo / Sửa chuyến | `src/components/itinerary/TripFormModal.tsx` | Form tạo & sửa chuyến đi tối giản |
| Lịch chọn ngày | `src/components/itinerary/DateRangePickerModal.tsx` | Lịch tháng `T2 → CN` chọn khoảng `Ngày đi – Ngày về`, tự tính số ngày/đêm |
| Thêm / Sửa điểm dừng | `src/components/itinerary/StopFormModal.tsx` | Form điểm dừng, bộ chọn Giờ/Phút trực quan, cảnh báo trùng giờ cùng ngày |
| Kéo-thả Timeline | `src/components/itinerary/DraggableStopList.tsx` | Hiển thị danh sách đánh số và kéo-thả nguyên thẻ bằng `PanResponder` + `Animated` |
| Lịch theo giờ | `src/components/itinerary/ItineraryHourlyView.tsx` | Góc nhìn lịch trình theo khung giờ trong ngày |
| Mời & Thành viên | `src/components/itinerary/InviteMembersModal.tsx` | Tạo mã mời 1 lần, vẽ mã QR, chia sẻ Deep Link, thu hồi, trao quyền / loại / rời chuyến |
| Tham gia chuyến | `src/components/itinerary/JoinTripModal.tsx` | Nhập mã mời hoặc dán Deep Link `travelmate://join?code=...` |
| Hook điều phối | `src/hooks/useCollaborativeItinerary.ts` | State tổng, lắng nghe Deep Link (`Linking`), NetInfo, WebSocket, optimistic reorder |
| API & Realtime Client | `src/services/itineraryApi.ts`, `src/services/realtimeClient.ts` | Gọi REST `/v1`, tự refresh token khi `401`, kết nối WebSocket & reconnect backoff |
| Cache cục bộ | `src/services/itineraryStorage.ts` | Lưu phiên khách và cache lịch trình vào `travelmate_module1.db` (`expo-sqlite`) |
| Validate & Ordering | `src/utils/itineraryValidation.ts`, `src/types/itinerary.ts` | Kiểm tra dữ liệu, parse Deep Link, sắp xếp theo giờ, kéo-thả, kiểm tra trùng giờ |
| Backend Module 1 | `backend/src/module1Routes.ts`, `backend/src/realtime.ts`, `backend/migrations/002_auth_and_idempotency.sql` | REST API `/v1/*`, bảng `guest_sessions` & `idempotency_records`, WebSocket server |

---

## 3. Luồng người dùng chính

### 3.1. Chế độ Khách (Guest Mode) & Xác thực
1. Lần đầu vào tab **Lịch trình**, người dùng chỉ cần nhập **Tên hiển thị** (`1–40` ký tự) — không cần đăng ký email/mật khẩu.
2. App gọi `POST /v1/auth/guest`, nhận cặp opaque token 256-bit (`accessToken` 15 phút, `refreshToken` 30 ngày) và lưu cục bộ; backend chỉ lưu mã băm SHA-256 trong `guest_sessions`.
3. Mọi request gọi REST đều gửi `Authorization: Bearer <accessToken>`; khi gặp `401`, app tự xoay vòng token qua `POST /v1/auth/refresh` một lần rồi gửi lại request.

### 3.2. Tạo chuyến đi & Mời thành viên (QR / Deep Link)
1. Bấm **`+ Tạo chuyến đi`**, nhập tên và chạm **`Ngày đi – Ngày về`** để chọn trên lịch tháng. Người tạo tự động có vai trò **`Trưởng đoàn` (`owner`)**.
2. Trong tab **`Tổng quan`** → **`Mời thành viên`** → **`Tạo mã mời & QR ngay`**: backend sinh mã 128-bit entropy (chỉ lưu hash SHA-256 trong `trip_invites`), app tạo Deep Link `travelmate://join?code=<mã>` và vẽ mã QR offline bằng `QRCodeView`.
3. Thành viên khác mở Deep Link hoặc dán mã vào **`Tham gia bằng mã mời / Deep Link`** (`POST /v1/invites/accept`) để gia nhập với vai trò **`Thành viên` (`member`)**. Mã mời chỉ dùng 1 lần (`409 INVITE_ALREADY_USED` nếu người khác dùng lại) và hết hạn sau 24 giờ (`410 INVITE_UNAVAILABLE`).

### 3.3. Lịch trình theo ngày, Tự xếp theo giờ & Kéo-thả sắp xếp
1. Chuyển giữa các ngày (`20/11`, `21/11`…) và giữa 2 chế độ **`Timeline`** / **`Lịch theo giờ`**.
2. Khi thêm mới hoặc đổi giờ điểm dừng:
   - Người dùng chọn giờ bằng **bộ chọn Giờ & Phút** trực quan hoặc các mốc nhanh (`08:00`, `10:00`, `12:00`, `15:00`, `18:30`).
   - Nếu trùng giờ với điểm khác trong cùng ngày, form hiển thị cảnh báo **`Thời gian bị trùng`**.
   - Khi lưu, backend tự sắp xếp lại thứ tự trong ngày theo `scheduled_at ASC` trong cùng transaction (ví dụ thêm `09:00` sau `12:00` thì `09:00` tự xếp lên trước).
3. Khi bấm **`Sắp xếp điểm dừng`**, người dùng chạm giữ và kéo-thả nguyên thẻ lên/xuống; các thẻ xung quanh trượt né mượt mà. Khi thả tay, app áp dụng optimistic reorder và gọi atomic `POST /v1/trips/:tripId/stops:reorder` kèm `baseVersion`. Nếu thiết bị khác vừa sửa trước đó, server trả `409 VERSION_CONFLICT` để app hoàn tác và báo tải lại bản mới nhất.

### 3.4. Đồng bộ thời gian thực (WebSocket) & Xử lý mất mạng
1. Khi mở chi tiết chuyến đi ở trạng thái online, app gọi `POST /v1/realtime-ticket` lấy ticket dùng 1 lần (60 giây), mở kết nối `ws(s)://<host>/v1/realtime`, gửi `authenticate` → `subscribe` theo `tripId` và hiển thị badge **`● Live`**.
2. Khi bất kỳ thành viên nào thêm/sửa/xóa/kéo-thả điểm dừng hoặc thay đổi thành viên, server phát `entity_changed` tới tất cả thiết bị đang theo dõi chuyến đi → app tự tải lại dữ liệu mới từ REST và hiện thông báo tức thời.
3. Khi mất mạng (`NetInfo` hoặc lỗi kết nối), badge chuyển **`● Offline`**, lịch trình đã tải vẫn xem được từ cache SQLite; khi có mạng trở lại, WebSocket tự nối lại với exponential backoff + jitter.

---

## 4. Ghi chú thay đổi so với bản thiết kế Figma

| Hạng mục | Thiết kế Figma gốc | Bản triển khai thực tế & Lý do |
| :--- | :--- | :--- |
| Màu sắc chủ đạo | Xanh dương (`#006FFD`) | Đồng bộ theo bảng màu xanh teal (`#167D80`, `#E4F3F1`, `#0E6267`) của `src/constants/theme.ts` để thống nhất toàn ứng dụng |
| Tab `Bản đồ` trong chi tiết chuyến | Có 3 tab `Tổng quan` / `Lịch trình` / `Bản đồ` | Lược bỏ tab `Bản đồ` và các ô nhập tọa độ GPS để giữ giao diện tối giản, tập trung đúng phạm vi lịch trình cộng tác của Module 1 (điều hướng bản đồ thuộc Live Trip) |
| Form tạo chuyến đi | Có thêm ô `Điểm đến`, `Thành viên`, `Mô tả` | Gọn lại còn `Tên chuyến đi` và `Ngày đi – Ngày về` (chọn trên lịch tháng) để khớp 100% schema `trips` trong `docs/database_schema.md`; quản lý thành viên tách riêng sang luồng mời QR/Deep Link bảo mật |
| Chọn giờ điểm dừng | Ô nhập `Giờ bắt đầu` / `Giờ kết thúc` dạng text | Chuyển thành bộ chọn **Giờ & Phút** trực quan + mốc giờ nhanh khớp trường `scheduledAt` trong API contract, tránh lỗi gõ sai định dạng trên điện thoại |
| Kéo-thả sắp xếp | Nút `Sắp xếp điểm dừng` dưới Timeline | Bổ sung chế độ kéo-thả nguyên thẻ (`PanResponder` + `Animated`) bật/tắt bằng chính nút `Sắp xếp điểm dừng` để giữ Timeline thường luôn gọn thoáng |

---

## 5. Kiểm thử tự động & Kịch bản UI Test

### 5.1. Automated Tests (`node:test`)

Chạy toàn bộ bộ test tại thư mục gốc dự án:

```powershell
node --test tests/*.test.js
```

Các file test thuộc Module 1:
- [tests/itineraryValidation.test.js](../tests/itineraryValidation.test.js) — 8 test cases: validate tên khách, chuyến đi, lịch ngày, điểm dừng, Deep Link & mã mời.
- [tests/itineraryOrdering.test.js](../tests/itineraryOrdering.test.js) — 3 test cases: tự xếp theo giờ (`09:00` trước `12:00`), kéo-thả `moveStopInList`, phát hiện trùng giờ.
- [tests/itineraryRealtime.test.js](../tests/itineraryRealtime.test.js) — 3 integration test cases WebSocket thật: ticket 1 lần, chặn `subscribe` chưa xác thực / sai quyền, broadcast `entity_changed` giữa 2 thiết bị & `access_revoked`.
- [tests/itineraryFlow.test.js](../tests/itineraryFlow.test.js) — 2 end-to-end flow tests: trọn luồng Guest → Tạo chuyến → QR/Deep Link → Tham gia & chặn mã đã dùng → Thêm điểm tự xếp theo giờ → Kéo-thả reorder → Xung đột `409` → Phân quyền `403` & rời chuyến.

### 5.2. Bảng kịch bản kiểm thử UI thủ công trên thiết bị thật

| STT | Kịch bản kiểm thử | Kết quả kỳ vọng | Trạng thái |
| :---: | :--- | :--- | :---: |
| 1 | Vào tab **Lịch trình**, để trống tên khách bấm **Tiếp tục** | Báo lỗi inline yêu cầu nhập tên hiển thị | `Pass` |
| 2 | Nhập tên khách hợp lệ và bấm **Tiếp tục** | Tạo phiên khách, mở màn **Chuyến đi của tôi** | `Pass` |
| 3 | Tạo chuyến đi mới, chọn ngày trên lịch tháng | Hiển thị đúng số ngày/đêm, tự mở chuyến mới tạo | `Pass` |
| 4 | Thêm điểm `12:00` rồi thêm tiếp điểm `09:00` cùng ngày | Điểm `09:00` tự động xếp trước `12:00` | `Pass` |
| 5 | Thêm/sửa điểm trùng đúng giờ `09:00` cùng ngày | Hiện hộp cảnh báo màu cam **Thời gian bị trùng** | `Pass` |
| 6 | Bấm **Sắp xếp điểm dừng** và kéo-thả nguyên thẻ | Thẻ xung quanh trượt né, thả tay lưu thứ tự mới | `Pass` |
| 7 | Xóa điểm dừng bằng nút `✕` | Hiện hộp thoại **Xóa điểm dừng?**, xác nhận thì xóa | `Pass` |
| 8 | Tạo mã mời QR & Deep Link, máy 2 nhập mã tham gia | Hiện mã QR + Deep Link, máy 2 vào đúng chuyến với vai trò Thành viên | `Pass` |
| 9 | Máy 1 thêm/kéo-thả điểm dừng khi 2 máy đều `● Live` | Máy 2 tự động cập nhật tức thời kèm toast thông báo | `Pass` |
| 10 | Tắt Wi-Fi trên điện thoại rồi bật lại | Chuyển `● Offline`, vẫn xem được cache, báo lỗi rõ khi sửa, tự nối lại `● Live` | `Pass` |

---

## 6. Ảnh chụp màn hình thực tế

1. **Chế độ Khách & Danh sách chuyến đi (`Chuyến đi của tôi`)**
   ![Chuyến đi của tôi](./screenshots/task3/01_chuyen_di_cua_toi.jpg)

2. **Tạo chuyến đi & Lịch chọn ngày**
   ![Tạo chuyến đi và lịch chọn ngày](./screenshots/task3/02_tao_chuyen_va_chon_ngay.jpg)

3. **Tổng quan chuyến đi & Mời thành viên (Mã QR + Deep Link)**
   ![Tổng quan và mời thành viên QR](./screenshots/task3/03_tong_quan_va_moi_qr.jpg)

4. **Lịch trình Timeline & Lịch theo giờ**
   ![Lịch trình Timeline và lịch theo giờ](./screenshots/task3/04_timeline_va_lich_theo_gio.jpg)

5. **Thêm / Sửa điểm dừng (Chọn giờ trực quan & Cảnh báo trùng giờ)**
   ![Thêm điểm dừng chọn giờ](./screenshots/task3/05_them_diem_dung_chon_gio.jpg)

6. **Kéo-thả sắp xếp điểm dừng & Hộp thoại xóa điểm dừng**
   ![Kéo thả và xóa điểm dừng](./screenshots/task3/06_keo_tha_va_xoa.jpg)

7. **Đồng bộ Realtime trên 2 thiết bị (`● Live`) & Trạng thái mất mạng (`● Offline`)**
   ![Đồng bộ Realtime và Offline](./screenshots/task3/07_realtime_va_offline.jpg)

8. **Terminal chạy automated tests Module 1 (`node --no-warnings --test tests/itinerary*.test.js` — pass 16/16)**
   ![Unit test Module 1 pass](./screenshots/task3/08_unit_test_pass.jpg)
