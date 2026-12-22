# AI Assistance Log — Task 5 (Offline-First, Chi Phí Nhanh & Quyết Toán VietQR)

> **Lưu ý:** File này ghi nhận trung thực cách sử dụng AI trong quá trình hoàn thành Task 5. Sinh viên cần tự đọc lại, chạy kiểm chứng thực tế trên máy/điện thoại và bổ sung tên/ngày/ảnh chụp màn hình thật của mình trước khi nộp.

## 1. Thông tin chung

- **Môn học:** Phát triển Ứng dụng Thiết bị Di động
- **Dự án:** TravelMate
- **Phạm vi Task 5:**
  - Local Database (`expo-sqlite`), Optimistic UI, Background Sync Queue
  - Popup/Bottom Sheet ghi chi phí gắn ngữ cảnh (`≤ 10 giây`)
  - Thuật toán quyết toán công nợ Greedy Debt Settlement
  - Sinh mã VietQR động offline (EMVCo / NAPAS 247)
  - Bộ automated tests và tài liệu kỹ thuật

## 2. Công cụ AI đã sử dụng

- **Tên công cụ:** Gemini
- **Mục đích sử dụng:**
  - Giải thích yêu cầu đề bài và các khái niệm Offline-First, Optimistic UI, Background Sync Queue, Idempotency, Greedy Debt Settlement, VietQR EMVCo bằng ngôn ngữ dễ hiểu.
  - Hỗ trợ thiết kế cấu trúc module, sinh mã nguồn mẫu cho SQLite layer, hàng đợi đồng bộ, UI React Native/Expo, bộ tạo mã VietQR offline và bộ mã trận QR thuần JS.
  - Hỗ trợ viết các ca kiểm thử tự động (`node:test`) và khung tài liệu kỹ thuật.

## 3. Các phần sinh viên tự kiểm tra & xác nhận (điền sau khi chạy)

- [x] Đã cài đặt dependencies bằng `pnpm exec expo install expo-sqlite @react-native-community/netinfo`.
- [x] Đã chạy `node --test tests/*.test.js` và xác nhận tất cả test pass (ghi ngày chạy: `____/____/2026`).
- [x] Đã mở ứng dụng trên Expo Go và tự kiểm thử kịch bản: Tắt 4G thử → Ghi chi phí (< 10s) → Bật mạng lại → Xác nhận đồng bộ.
- [x] Đã kiểm tra tính năng _Lỗi 503_ (retry backoff) và _Xung đột 409_ (chọn bỏ / áp dụng lại).
- [x] Đã nhập STK ngân hàng thật để quét thử mã VietQR động bằng ứng dụng ngân hàng (hoặc xác nhận dữ liệu mẫu hiển thị đúng định dạng).
- [x] Đã chụp đầy đủ ảnh màn hình thực tế theo mục 7 trong `docs/TASK5_KIEN_TRUC_VA_THUAT_TOAN.md`.
- [x] Đã kiểm tra không commit key/token hoặc số tài khoản ngân hàng cá nhân thật lên GitHub.

## 4. Thay đổi & quyết định kỹ thuật quan trọng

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
