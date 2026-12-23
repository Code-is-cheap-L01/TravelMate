# TravelMate — Kiến trúc Backend, CSDL & Quy trình CI/CD (Task 2)

Tài liệu này mô tả kiến trúc hệ thống Backend, cơ sở dữ liệu, cơ chế đồng bộ real-time/offline queue, bảo mật môi trường và quy trình CI/CD đóng gói Android APK phục vụ báo cáo đồ án.

---

## 1. Kiến trúc tổng thể hệ thống (System Architecture)

Hệ thống Backend của TravelMate được xây dựng theo kiến trúc phân lớp (**Routes → Middleware → Services → PostgreSQL Pool**) bằng **Node.js 24 LTS + TypeScript + Express + WebSocket (`ws`)**, vận hành độc lập trên **Render Web Service** và kết nối tới **PostgreSQL trên Neon**.

```mermaid
flowchart LR
    subgraph Mobile["Android App (React Native + Expo)"]
        UI["UI Screens"]
        LocalDB["Local SQLite (expo-sqlite)\n& Offline Outbox"]
        Secure["Token Store (expo-secure-store)"]
    end

    subgraph Backend["Render Web Service (Node.js 24 + TS)"]
        API["REST API /v1 (Express)"]
        WS["Realtime Hub /v1/realtime (ws)"]
        MW["Middleware: Request-ID, Helmet,\nRate Limit, Auth, Idempotency"]
        SVC["Domain Services:\nAuth, Trip, Stop, Expense, Sync"]
    end

    subgraph DB["Neon Serverless PostgreSQL"]
        PG[("PostgreSQL\n001_initial_schema.sql\n002_backend_infra.sql")]
    end

    UI --> LocalDB
    LocalDB -- "HTTPS REST /v1 + /v1/sync" --> MW --> API --> SVC --> PG
    Secure -- "Bearer Access Token" --> MW
    UI <-- "WSS entity_changed / access_revoked" --> WS
    SVC -- "Publish change after COMMIT" --> WS
```

### Lựa chọn công nghệ & lý do
| Thành phần | Công nghệ | Lý do lựa chọn |
| :--- | :--- | :--- |
| Runtime & Ngôn ngữ | Node.js 24 LTS + TypeScript (`strict: true`) | Đồng nhất ngôn ngữ với React Native/Expo client, kiểm tra kiểu tĩnh ở thời điểm biên dịch. |
| REST API & Security | Express 4 + `helmet` + `cors` | Nhẹ, dễ kiểm soát middleware idempotency, ETag/`If-Match` và schema lỗi chuẩn hóa. |
| Realtime | `ws` (WebSocket trên cùng HTTP server `/v1/realtime`) | Không phát sinh hạ tầng riêng, xác thực bằng ticket dùng 1 lần (`POST /v1/realtime-ticket`) tránh lộ token qua URL. |
| CSDL Server | PostgreSQL trên Neon (`pg` Pool) | Hỗ trợ giao dịch ACID, `DEFERRABLE INITIALLY DEFERRED` constraint trigger (đảm bảo tổng chia hóa đơn VND luôn khớp) và partial unique index. |
| Kiểm thử tích hợp | Vitest + Supertest + PGlite | Chạy 100% SQL migration và trigger PostgreSQL thật trong tiến trình test mà không cần server DB ngoài trong CI. |

---

## 2. Thiết kế Cơ sở dữ liệu & Quản lý Migration

CSDL được quản lý bằng migration đánh số tuần tự (`backend/src/db/migrate.ts`), tự động theo dõi phiên bản đã chạy trong bảng `schema_migrations` để mỗi migration chỉ thực thi đúng một lần trên mỗi môi trường:

1. **`backend/migrations/001_initial_schema.sql` (Nghiệp vụ cốt lõi):**
   - `users`, `trips`, `trip_members`, `trip_invites`, `itinerary_stops`, `expenses`, `expense_allocations`, `sync_changes`.
   - Ràng buộc toàn vẹn ở tầng CSDL:
     - Trigger `trips_owner_active_check` & `trip_members_owner_active_check`: đảm bảo mỗi chuyến đi luôn có đúng 1 `owner` ở trạng thái `active`.
     - Trigger `expense_allocation_total_on_expense` & `expense_allocation_total_on_allocation` (trì hoãn tới cuối transaction): đảm bảo tổng `expense_allocations.amount_vnd` luôn bằng chính xác `expenses.amount_vnd`.
     - Partial unique index `itinerary_stops_active_position_unique`: ngăn trùng thứ tự điểm dừng trong cùng ngày; thao tác reorder dùng vùng vị trí tạm (`+1,000,000`) trong 1 transaction nguyên tử trước khi ghi thứ tự mới.
2. **`backend/migrations/002_backend_infra.sql` (Hạ tầng vận hành):**
   - `schema_migrations`: theo dõi trạng thái migration.
   - `auth_token_families` & `auth_sessions`: lưu SHA-256 hash của access/refresh token, hỗ trợ token rotation và thu hồi cả family khi phát hiện dùng lại refresh token cũ.
   - `idempotency_records`: lưu kết quả `Idempotency-Key` (với auth endpoints được mã hóa bằng **AES-256-GCM**, không lưu token dạng plaintext).
   - `sync_mutation_results`: lưu kết quả theo `(user_id, client_mutation_id)` để retry hàng đợi offline không tạo bản ghi trùng.
   - `realtime_tickets`: ticket WebSocket ngắn hạn (TTL 60 giây), dùng một lần.

---

## 3. Cơ chế Đồng bộ Real-time & Offline Queue (Xử lý xung đột)

### 3.1. Hàng đợi đồng bộ ngầm (Offline Sync Queue)
- **Đẩy mutation hàng loạt (`POST /v1/sync`):** nhận tối đa 50 mutations từ outbox của thiết bị (`trip`, `itineraryStop`, `expense`), xử lý tuần tự và độc lập từng transaction:
  - **Idempotency:** nếu `(userId, clientMutationId)` đã áp dụng trước đó, server trả `status: "duplicate"` cùng kết quả gốc, không tạo dữ liệu trùng.
  - **Quan hệ phụ thuộc (`dependsOn`):** ví dụ tạo `trip` rồi tạo `itineraryStop` khi offline; nếu mutation tiên quyết thất bại/xung đột, mutation phụ thuộc trả `status: "rejected"` (`DEPENDENCY_NOT_APPLIED`).
- **Kéo thay đổi tăng dần (`GET /v1/sync/changes?cursor=...`) & Khởi tạo (`GET /v1/sync/snapshot`):** trả toàn bộ cập nhật và tombstone (`operation: "delete"`) theo cursor tăng dần từ `sync_changes`, tự động lọc theo các chuyến đi mà user hiện đang là thành viên `active`.

### 3.2. Cơ chế xử lý xung đột (Version + Server Timestamp Conflict Resolution)
Thay vì dựa vào đồng hồ trên điện thoại người dùng (dễ sai lệch múi giờ hoặc chỉnh giờ thủ công gây ghi đè âm thầm), TravelMate sử dụng **Optimistic Concurrency Control kết hợp mốc thời gian phía server**:
- Mọi thực thể (`trip`, `itineraryStop`, `expense`) có số nguyên `version` tăng đơn điệu do server cấp và mốc `updatedAt` (`timestamptz`) do server ghi nhận.
- REST cập nhật/xóa yêu cầu header `If-Match: "<version>"` (thiếu trả `428 PRECONDITION_REQUIRED`); Offline sync yêu cầu `baseVersion`.
- Nếu dữ liệu đã bị thiết bị khác cập nhật trước đó, server từ chối ghi đè và trả `409 VERSION_CONFLICT` (hoặc `status: "conflict"` trong `POST /v1/sync`) kèm `currentEntity` chứa `version` và `updatedAt` mới nhất để ứng dụng hiển thị lựa chọn khôi phục cho người dùng.

### 3.3. Đồng bộ Real-time qua WebSocket (`/v1/realtime`)
1. Client gọi `POST /v1/realtime-ticket` (có `Bearer` token) để nhận ticket 1 lần (hết hạn sau 60s).
2. Client kết nối `wss://<host>/v1/realtime` (không truyền token trên URL) và gửi `{"type":"authenticate","ticket":"..."}`.
3. Client đăng ký theo chuyến đi bằng `{"type":"subscribe","tripId":"..."}` — server xác minh membership `active` trước khi cho phép.
4. Sau khi mọi transaction ghi dữ liệu commit thành công, `RealtimeHub` phát sự kiện `entity_changed` (kèm `cursor`, `entityType`, `entityId`, `operation`, `version`, `updatedAt`) tới các thành viên đang subscribe. Khi thành viên rời/bị loại khỏi chuyến đi, server gửi ngay `access_revoked` và hủy subscription.

---

## 4. Xác thực, Phân quyền & Bảo mật môi trường

- **Danh tính Guest Token Opaque:** `POST /v1/auth/guest` và `POST /v1/auth/refresh` sinh token 256-bit entropy (`crypto.randomBytes(32)`), chỉ lưu SHA-256 hash trong DB. Access token hết hạn sau 15 phút; refresh token hết hạn sau 30 ngày và rotate mỗi lần dùng. Nếu refresh token đã rotate bị dùng lại với `Idempotency-Key` khác, server trả `401 REFRESH_TOKEN_REUSE` và thu hồi toàn bộ token family.
- **Phân quyền tầng server (RBAC):** kiểm tra quyền `owner`/`member` trên mọi request; người ngoài chuyến đi nhận `404 NOT_FOUND` để không rò rỉ sự tồn tại của Trip; chỉ người tạo khoản chi mới được sửa/xóa khoản chi (`403 FORBIDDEN`).
- **Tài khoản test ổn định (QA/Chấm bài):** script `pnpm run seed` (trong `backend/`) tạo nhanh bộ dữ liệu mẫu gồm 3 tài khoản test (Trưởng đoàn An, Thành viên Bình, Thành viên Chi), 1 chuyến đi Đà Lạt có sẵn lịch trình, chi phí và mã mời mở; bị chặn ở môi trường `production` trừ khi bật rõ `ENABLE_TEST_SEED=true`.
- **Quản lý biến môi trường an toàn:**
  - Secrets (`DATABASE_URL`, `AUTH_CACHE_ENCRYPTION_KEY`, `EXPO_TOKEN`) chỉ khai báo trên Render Dashboard và GitHub Actions Secrets.
  - `.gitignore` chặn toàn bộ `.env` / `.env.*` (chỉ giữ `.env.example`), kết hợp job `secret-guard` trong CI kiểm tra trên mọi PR/push.
  - Access log chuẩn hóa JSON không ghi header `Authorization`, token, mã mời hay nội dung chi tiêu.

---

## 5. Quy trình Triển khai & CI/CD đóng gói Android APK

### 5.1. Triển khai Backend (Render + Neon)
- File Blueprint: [`render.yaml`](../render.yaml) cấu hình Render Web Service (`rootDir: backend`, `runtime: node` 24.14.1, `buildCommand: corepack enable && pnpm install --frozen-lockfile && pnpm run build`, `startCommand: pnpm run start`, `healthCheckPath: /v1/health`).
- **Địa chỉ triển khai trực tuyến:** `https://travelmate-backend-u841.onrender.com` (`GET /v1/health`, REST `/v1`, WSS `/v1/realtime`).
- Khi khởi động, `server.ts` tự chạy `runMigrations(db)` an toàn (chỉ áp dụng migration mới: `001_initial_schema.sql`, `002_backend_infra.sql`) trước khi mở cổng HTTP & WebSocket.
- Neon PostgreSQL (region `ap-southeast-1`, Singapore) sử dụng pooled connection string lưu trong biến `DATABASE_URL` của Render.

### 5.2. Pipeline GitHub Actions
1. **Backend CI ([`.github/workflows/backend-ci.yml`](../.github/workflows/backend-ci.yml)):**
   - Kích hoạt trên mọi push/PR tác động tới `backend/` hoặc `render.yaml`.
   - Job `secret-guard`: đảm bảo không có file `.env` thật lọt vào Git.
   - Job `backend-test-and-build`: chạy trên Node 24 LTS + pnpm 10.30.3 (`pnpm install --frozen-lockfile` → `pnpm run typecheck` → `pnpm run build` → `pnpm test`).
2. **Android APK Build & Release ([`.github/workflows/android-apk-release.yml`](../.github/workflows/android-apk-release.yml)):**
   - Kích hoạt khi gắn release tag (`v*.*.*`, ví dụ `v1.0.0`) hoặc chạy thủ công qua `workflow_dispatch`.
   - Cấu hình phiên bản & tương thích Android trong [`app.json`](../app.json) (`version: "1.0.0"`, `android.versionCode: 1`, `android.package: "com.codeischeap.travelmate"`, `minSdk: 24`, kiểm thử tương thích **Android 13 / API Level 33** và **Android 16 / API Level 36**) và [`eas.json`](../eas.json) (`android.buildType: "apk"`).
   - Tự động build APK qua **EAS Build** (`secrets.EXPO_TOKEN`), tải file `TravelMate-<version>-android-api33.apk`, đính kèm làm GitHub Workflow Artifact và xuất bản lên **GitHub Releases** kèm link tải trực tiếp.

---

## 6. Kết quả Kiểm thử tự động (Unit & Integration Tests)

Toàn bộ 6 tệp kiểm thử (15 test cases) chạy bằng `pnpm test` trong `backend/` với engine PostgreSQL thật (PGlite):

| Bộ kiểm thử | Phạm vi kiểm chứng |
| :--- | :--- |
| `tests/unit/settlement.test.ts` (4 tests) | Chia đều VND nguyên có số dư (+1 VND theo UUID tăng dần), người trả ngoài danh sách chia, bù trừ nợ đa chiều về 0, trường hợp không phát sinh giao dịch. |
| `tests/unit/validation.test.ts` (3 tests) | Kiểm tra ISO date, IANA timezone, phân tích header `If-Match`, độ dài entropy token và mã hóa/giải mã AES-256-GCM. |
| `tests/integration/migration.test.ts` (2 tests) | Tính lặp an toàn (idempotent) của migration runner `001` + `002`, kiểm chứng PostgreSQL deferred trigger chặn allocation lệch tổng chi phí. |
| `tests/integration/auth-and-trips.test.ts` (2 tests) | Guest auth idempotency + `409 IDEMPOTENCY_KEY_REUSED`, refresh rotation + `401 REFRESH_TOKEN_REUSE` thu hồi cả family, phân quyền Trip, `428`/`409 VERSION_CONFLICT`, vòng đời lời mời và chuyển quyền `owner` nguyên tử. |
| `tests/integration/stops-and-expenses.test.ts` (2 tests) | CRUD điểm dừng, `stops:reorder` nguyên tử (rollback khi version cũ), sửa chi phí chỉ cho người tạo (`403`), chặn thành viên `inactive` ở khoản chi mới nhưng vẫn giữ lịch sử quyết toán. |
| `tests/integration/sync-and-realtime.test.ts` (2 tests) | Offline batch `POST /v1/sync` có `dependsOn`, retry `duplicate`, phát hiện `conflict` và từ chối mutation phụ thuộc (`DEPENDENCY_NOT_APPLIED`), `snapshot`/`changes` có tombstone, và WebSocket thực nhận `entity_changed` + `access_revoked`. |
