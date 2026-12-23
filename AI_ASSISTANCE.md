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
  - Chạy thực tế `pnpm run build` (TypeScript strict mode, 0 lỗi) và `pnpm test` (6/6 test files, 15/15 test cases đạt).
  - Đồng bộ công cụ quản lý gói sang `pnpm` (`backend/pnpm-lock.yaml`, `backend/package.json`, `package.json`, `render.yaml`, `.github/workflows/backend-ci.yml`).
  - Rà soát `.gitignore`, `.env.example` và toàn bộ mã nguồn để đảm bảo không chứa secrets, thông tin tài khoản thật hay signing credentials.
  - Cấu hình biến môi trường thật (`DATABASE_URL`, `AUTH_CACHE_ENCRYPTION_KEY`, `EXPO_TOKEN`) trực tiếp trên Neon, Render và GitHub Secrets ngoài repo.
