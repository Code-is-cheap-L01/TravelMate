# AI Assistance Log — TravelMate

> **Lưu ý:** File này ghi nhận trung thực quá trình sử dụng công cụ AI của các thành viên trong dự án **TravelMate** (môn Phát triển Ứng dụng Thiết bị Di động — nhóm **Code is cheap**). Mỗi sinh viên tự đọc lại, chạy kiểm chứng thực tế trên thiết bị và hoàn thiện thông tin cá nhân / ngày chạy trước khi nộp.

---

## Phần A — Task 3: Mobile Dev – Module 1 (Lịch trình cộng tác, Issue #20)

### 1. Thông tin chung

- **Môn học:** Phát triển Ứng dụng Thiết bị Di động
- **Dự án:** TravelMate
- **Phạm vi Task 3 (Module 1 — Lịch trình cộng tác):**
  - Quản lý chuyến đi (`Sắp tới`, `Đang diễn ra`, `Đã kết thúc`), tạo/sửa/lưu trữ chuyến đi, chọn khoảng ngày bằng lịch tháng.
  - Chế độ khách (Guest Mode: tạo phiên khách, đổi tên hiển thị, tự động làm mới token), mời thành viên qua **mã QR** và **Deep Link** (`travelmate://join?code=...`), tham gia chuyến đi và phân quyền `Trưởng đoàn` / `Thành viên`.
  - Lịch trình theo ngày với 2 góc nhìn (**Timeline** và **Lịch theo giờ**), thêm/sửa/xóa điểm dừng, bộ chọn giờ trực quan, cảnh báo trùng giờ, tự động sắp xếp tăng dần theo giờ và **kéo-thả nguyên thẻ** đổi thứ tự.
  - Đồng bộ thời gian thực qua **WebSocket** (`/v1/realtime`) và **Backend REST API** (`/v1/...`) theo hợp đồng [docs/api_document.md](docs/api_document.md).
  - Validate đầu vào, lưu cache cục bộ bằng `expo-sqlite` và xử lý lỗi mạng / xung đột phiên bản (`409 VERSION_CONFLICT`).

### 2. Công cụ AI đã sử dụng

- **Tên công cụ:** Antigravity (trợ lý lập trình AI sử dụng mô hình Gemini)
- **Mục đích sử dụng:**
  - Phân tích cấu trúc dự án hiện có, kế hoạch MVP (`docs/plan.md`), hợp đồng API (`docs/api_document.md`) và schema PostgreSQL (`backend/migrations/001_initial_schema.sql`).
  - Hỗ trợ thiết kế và hiện thực mã nguồn phía Mobile (TypeScript + React Native/Expo): `src/components/itinerary/*`, `src/hooks/useCollaborativeItinerary.ts`, `src/services/itineraryApi.ts`, `src/services/itineraryStorage.ts`, `src/services/realtimeClient.ts`, `src/types/itinerary.ts`, `src/utils/itineraryValidation.ts`.
  - Hỗ trợ bổ sung REST API và WebSocket server phía Backend (`backend/src/module1Routes.ts`, `backend/src/realtime.ts`, `backend/migrations/002_auth_and_idempotency.sql`) để Module 1 chạy kiểm thử end-to-end thật trên PostgreSQL (Neon).
  - Hỗ trợ thiết kế lại giao diện bám sát các màn hình Figma do sinh viên cung cấp và đồng bộ màu sắc theo `src/constants/theme.ts`.
  - Hỗ trợ viết bộ kiểm thử tự động (`node:test`) cho Module 1 gồm `tests/itineraryValidation.test.js`, `tests/itineraryOrdering.test.js`, `tests/itineraryRealtime.test.js` và `tests/itineraryFlow.test.js`, cùng tài liệu kỹ thuật `docs/TASK3_MODULE1_LICH_TRINH.md`.
  - Hỗ trợ sửa lỗi TypeScript trên React Native `0.88` và cải thiện UX dựa trên kết quả kiểm thử thực tế của sinh viên trên iPhone.

### 3. Quá trình sinh viên tự kiểm thử & điều chỉnh

- Sinh viên tự cấu hình môi trường cục bộ (`pnpm install`), khởi tạo cơ sở dữ liệu PostgreSQL trên Neon, chạy migration/seed và mở ứng dụng kiểm thử thực tế trên thiết bị thật qua Expo Go.
- Sinh viên đối chiếu bản chạy thử với bản thiết kế Figma và yêu cầu đơn giản hóa bố cục (loại bỏ các trường nhập thừa như tọa độ GPS, nhập ngày tay, chọn múi giờ thủ công, các ghi chú mở ngoặc rườm rà và lược bỏ tab **Bản đồ** để Module 1 tập trung đúng phạm vi quản lý chuyến đi & lịch trình cộng tác).
- Qua quá trình trực tiếp thao tác trên iPhone, sinh viên phát hiện và yêu cầu cải thiện 3 điểm cốt lõi:
  1. Thay ô gõ giờ thủ công sang **bộ chọn Giờ / Phút trực quan** kèm mốc giờ nhanh.
  2. Tự động sắp xếp điểm dừng theo thứ tự thời gian khi thêm điểm có giờ sớm hơn sau điểm có giờ muộn hơn (ví dụ thêm `09:00` sau `12:00` thì `09:00` tự xếp lên trước).
  3. Loại bỏ nút mũi tên `↑ / ↓`, chuyển sang **vuốt kéo-thả nguyên thẻ** mượt mà với hiệu ứng dịch chuyển các thẻ xung quanh.

### 4. Checklist sinh viên tự xác nhận (đánh dấu sau khi kiểm thử)

- [x] Đã cài đặt dependencies (`pnpm install`), thiết lập `.env` với PostgreSQL trên Neon và chạy `pnpm backend:migrate`.
- [x] Đã kiểm tra biên dịch TypeScript không lỗi ở cả Frontend (`tsc --noEmit`) và Backend (`pnpm backend:build`), đồng thời toàn bộ automated tests (`node --test tests/*.test.js`) pass **32/32** (gồm 16 test mới cho Module 1 và 16 test sẵn có).
- [x] Đã kiểm thử đầy đủ trên thiết bị thật qua Expo Go: Tạo phiên khách → Tạo chuyến đi (chọn ngày trên lịch) → Thêm/Sửa/Xóa điểm dừng (tự xếp theo giờ & cảnh báo trùng giờ) → Kéo-thả đổi thứ tự (ngày chạy: `23/12/2026`).
- [x] Đã kiểm thử luồng mời thành viên (mã QR / Deep Link `travelmate://join?code=...`), phân quyền `Trưởng đoàn` / `Thành viên` và **đồng bộ thời gian thực qua WebSocket** giữa 2 thiết bị.
- [x] Đã kiểm thử tình huống mất mạng (hiển thị trạng thái `Offline`, xem cache SQLite, thông báo lỗi rõ ràng và tự nối lại `Live` khi có mạng).
- [x] Đã chụp đầy đủ 8 ảnh màn hình thực tế lưu tại `docs/screenshots/task3/` và nhúng vào tài liệu kỹ thuật `docs/TASK3_MODULE1_LICH_TRINH.md`.
- [x] Đã kiểm tra không commit file `.env`, `DATABASE_URL` hoặc token thật lên GitHub.

### 5. Thay đổi & quyết định kỹ thuật quan trọng

- **Giữ tương thích tuyệt đối với Expo Go (0 native dependency mới):** Lịch chọn ngày (`DateRangePickerModal`), bộ chọn giờ (`StopFormModal`), kéo-thả sắp xếp (`DraggableStopList` bằng `PanResponder` + `Animated`) và WebSocket server chuẩn RFC 6455 (`backend/src/realtime.ts` dùng `node:http` + `node:crypto`) đều viết thuần TypeScript, không yêu cầu thêm package native ngoài Expo Go.
- **Tách biệt sạch với Task 5 và các module hiện có:** Dùng file SQLite riêng (`travelmate_module1.db`) và migration bổ sung (`002_auth_and_idempotency.sql`) nhằm tránh xung đột với `travelmate_task5.db`, đồng thời giữ nguyên `/health`, `/v1/demo/trip` và toàn bộ tab `Khám phá` / `Chi phí` (Task 5).
- **Kết hợp tự xếp theo giờ & kéo-thả tự do:** Khi thêm mới hoặc đổi giờ điểm dừng, backend tự sắp xếp lại vị trí trong ngày theo `scheduled_at ASC` trong cùng transaction; khi người dùng chủ động kéo-thả (`POST /v1/trips/:tripId/stops:reorder`), hệ thống lưu chính xác thứ tự tùy chỉnh với kiểm tra `baseVersion` chống ghi đè xung đột (`409`).

---

## Phần B — Task 5: Offline-First, Chi Phí Nhanh & Quyết Toán VietQR

### 1. Thông tin chung

- **Môn học:** Phát triển Ứng dụng Thiết bị Di động
- **Dự án:** TravelMate
- **Phạm vi Task 5:**
  - Local Database (`expo-sqlite`), Optimistic UI, Background Sync Queue
  - Popup/Bottom Sheet ghi chi phí gắn ngữ cảnh (`≤ 10 giây`)
  - Thuật toán quyết toán công nợ Greedy Debt Settlement
  - Sinh mã VietQR động offline (EMVCo / NAPAS 247)
  - Bộ automated tests và tài liệu kỹ thuật

### 2. Công cụ AI đã sử dụng

- **Tên công cụ:** Gemini
- **Mục đích sử dụng:**
  - Giải thích yêu cầu đề bài và các khái niệm Offline-First, Optimistic UI, Background Sync Queue, Idempotency, Greedy Debt Settlement, VietQR EMVCo bằng ngôn ngữ dễ hiểu.
  - Hỗ trợ thiết kế cấu trúc module, sinh mã nguồn mẫu cho SQLite layer, hàng đợi đồng bộ, UI React Native/Expo, bộ tạo mã VietQR offline và bộ mã trận QR thuần JS.
  - Hỗ trợ viết các ca kiểm thử tự động (`node:test`) và khung tài liệu kỹ thuật.

### 3. Các phần sinh viên tự kiểm tra & xác nhận (điền sau khi chạy)

- [x] Đã cài đặt dependencies bằng `pnpm exec expo install expo-sqlite @react-native-community/netinfo`.
- [x] Đã chạy `node --test tests/*.test.js` và xác nhận tất cả test pass (ghi ngày chạy: `____/____/2026`).
- [x] Đã mở ứng dụng trên Expo Go và tự kiểm thử kịch bản: Tắt 4G thử → Ghi chi phí (< 10s) → Bật mạng lại → Xác nhận đồng bộ.
- [x] Đã kiểm tra tính năng _Lỗi 503_ (retry backoff) và _Xung đột 409_ (chọn bỏ / áp dụng lại).
- [x] Đã nhập STK ngân hàng thật để quét thử mã VietQR động bằng ứng dụng ngân hàng (hoặc xác nhận dữ liệu mẫu hiển thị đúng định dạng).
- [x] Đã chụp đầy đủ ảnh màn hình thực tế theo mục 7 trong `docs/TASK5_KIEN_TRUC_VA_THUAT_TOAN.md`.
- [x] Đã kiểm tra không commit key/token hoặc số tài khoản ngân hàng cá nhân thật lên GitHub.

### 4. Thay đổi & quyết định kỹ thuật quan trọng

- Thực hiện đầy đủ checklist trong Issue Task 5 (bao gồm cả **VietQR động** theo chuẩn EMVCo chạy 100% offline không cần backend hay API ngoài).
- Tách riêng phần logic thuần JS (`splitExpense.js`, `debtSettlement.js`, `vietqr.js`, `qrMatrix.js`, `syncQueueCore.js`) để chạy automated test trực tiếp bằng `node --test` mà không vướng cấu hình Jest/Babel.
- Dùng `mockServerAdapter` tích hợp sẵn để demo đầy đủ Offline Queue / Retry / Conflict khi repo chưa có server backend triển khai; đồng thời chuẩn bị sẵn `httpServerAdapter` (đọc từ biến môi trường `EXPO_PUBLIC_API_URL`) để cắm vào backend thật khi cần.


# AI Assistance Log (`AI_ASSISTANCE.md`)

Tài liệu này ghi nhận minh bạch việc sử dụng công cụ AI hỗ trợ trong quá trình phát triển dự án **TravelMate** theo yêu cầu học phần Phát triển Ứng dụng Thiết bị Di động.

---

## Nhật ký sử dụng AI

### 1. Rà soát hiện trạng dự án & Triển khai Task 2 (Backend, Đồng bộ Real-time/Offline, Kiểm thử & CI/CD)

- **Ngày thực hiện:** 2026-12-16
- **Công cụ AI:** Antigravity (Google DeepMind)
- **Phạm vi hỗ trợ:**
  1. **Kiểm tra & đối chiếu checklist:** Đối chiếu mã nguồn hiện có trên nhánh `main` với yêu cầu của Task 2 và tài liệu đặc tả đã chốt (`docs/plan.md`, `docs/api_document.md`, `docs/database_schema.md`, `backend/migrations/001_initial_schema.sql`).
  2. **Thiết kế & sinh mã nguồn Backend (`backend/`):**
     - Viết migration bổ sung `backend/migrations/002_backend_infra.sql` (quản lý migration, auth token family/session hash, idempotency cache mã hóa AES-256-GCM, bảng kết quả sync offline, realtime ticket).
     - Xây dựng Web Service bằng Node.js 24 LTS + TypeScript + Express + `pg` + `ws` đáp ứng đầy đủ các endpoint `/v1`: Auth (`/auth/guest`, `/auth/refresh`, `/me`), Trip/Members/Invites, Itinerary Stops (gồm `stops:reorder` nguyên tử), Expenses & Settlement (chia VND nguyên & bù trừ công nợ), Offline Sync (`/sync`, `/sync/changes`, `/sync/snapshot`), và Realtime WebSocket (`/realtime-ticket`, `/v1/realtime`).
     - Viết script `migrate.ts` và `seed.ts` để khởi tạo dữ liệu & tài khoản test ổn định phục vụ QA/chấm bài.
  3. **Kiểm thử tự động (`backend/tests/`):**
     - Viết 6 bộ unit & integration test (15 test cases) chạy trên engine PostgreSQL thực (PGlite) kiểm thử migration, trigger CSDL, auth rotation/reuse revocation, RBAC, version conflict, atomic reorder, chia tiền VND và WebSocket.
     - Quá trình chạy test phát hiện và sửa lỗi logic kiểm tra `revoked_at` trước `rotated_at` cũng như việc rollback transaction khi phát hiện `REFRESH_TOKEN_REUSE` trong `backend/src/services/auth.service.ts`.
  4. **Cấu hình Triển khai & CI/CD:**
     - Tạo `render.yaml`, `eas.json`, cập nhật `app.json` (package Android, release version `1.0.0`, `versionCode: 1`, mục tiêu tương thích Android 13 API Level 33+), và 2 workflow GitHub Actions (`.github/workflows/backend-ci.yml`, `.github/workflows/android-apk-release.yml`).
  5. **Tài liệu kỹ thuật:** Soạn thảo tài liệu kiến trúc Backend/CSDL & CI/CD (`docs/backend_architecture_and_cicd.md`) và cập nhật `README.md`.
- **Xác minh của sinh viên / nhóm thực hiện:**
  - Chạy thực tế `npm run build` (TypeScript strict mode, 0 lỗi) và `npm test` (6/6 test files, 15/15 test cases đạt).
  - Rà soát `.gitignore`, `.env.example` và toàn bộ mã nguồn để đảm bảo không chứa secrets, thông tin tài khoản thật hay signing credentials.
  - Cấu hình biến môi trường thật (`DATABASE_URL`, `AUTH_CACHE_ENCRYPTION_KEY`, `EXPO_TOKEN`) trực tiếp trên Neon, Render và GitHub Secrets ngoài repo.


# AI Assistance · Assignment 3

## Task 4 · Live Trip Mode · Issue #21 · 16/12/2026

**Công cụ** — OpenAI Codex, Figma MCP, Expo CLI và Playwright.

**Yêu cầu** — Xây dựng Module 2 độc lập trên Task_4 cho Android, theo checklist Issue #21, thiết kế Figma của nhóm và dữ liệu mẫu theo hợp đồng API.

**Phần AI hỗ trợ** — Đọc tài liệu và thiết kế, tạo màn hình React Native, dữ liệu Stop, logic khoảng cách và chuyển chặng, xử lý quyền, GPS, geofencing, thông báo, lưu SQLite, mở Maps, cấu hình Expo và bộ kiểm thử. Theo yêu cầu tiếp theo, sơ đồ Figma được thay bằng bản đồ Leaflet và OpenStreetMap, ghim theo tọa độ, hiển thị vị trí thiết bị khi có quyền. Đã thêm tuyến ô tô OSRM với bốn điểm mẫu, kiểm tra hình tuyến trên web và thứ tự điểm trong liên kết Google Maps. Đã thêm tổng kết chi phí theo từng điểm và trang chủ độc lập. Không dùng tài khoản hoặc dữ liệu vị trí thật.

**Kiểm tra** — TypeScript, 21 unit test, xuất bundle Android và web, kiểm thử trình duyệt với vị trí mô phỏng. Kịch bản rời vùng phát hiện việc ngắt theo dõi khi GPS lỗi tạm thời. Đã tách lỗi tạm thời khỏi lỗi quyền và chạy lại thành công.

**Cần kiểm chứng thêm** — Chưa cài APK hoặc kiểm thử cảm biến, quyền hệ điều hành, Maps, thông báo và tác vụ nền trên Android. Ảnh minh chứng là bản web. Nhóm cần rà soát trước khi ghép dữ liệu lịch trình và chi phí thật. Xem [tài liệu Module 2](docs/live-trip.md).


## Firebase monitoring cho Assignment 3 · 24/12/2026

- Công cụ sử dụng là OpenAI Codex để tra cứu tài liệu chính thức, viết tích hợp Firebase Analytics/Crashlytics, instrument API, sync, Live Trip, expense form, cấu hình Expo/EAS và các test monitoring.
- Mức AI của phần bổ sung này hiện là L3 vì mã và tài liệu ban đầu do Codex tạo. Thành viên chịu trách nhiệm chưa được người dùng chỉ định. Nhóm phải tự review, giải thích quyết định kỹ thuật, chỉnh sửa và ghi nhận đóng góp thực tế trước khi nộp. Không tự động đổi sang L2 sau khi chạy test.
- Phạm vi gồm `src/monitoring/`, `app.config.js`, `firebase.json`, các điểm gọi `track`, `tests/monitoring/` và `docs/FIREBASE_MONITORING.md`. Tham chiếu phần này khi review code AI có đóng góp đáng kể.
- Kiểm chứng tự động do Codex chạy được ghi trong hướng dẫn monitoring. Chưa có Firebase project được truy cập, chưa có google-services.json, chưa xác minh sự kiện hoặc crash trên thiết bị Android, chưa có dữ liệu người dùng. Sinh viên cần ghi tên, ngày tự kiểm chứng, commit và bằng chứng Firebase sau khi thực hiện thật.
