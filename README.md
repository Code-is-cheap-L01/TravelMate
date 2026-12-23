# TravelMate

TravelMate là ứng dụng điều hành du lịch nhóm all-in-one, tự động kết nối lịch trình, điều hướng 1 chạm và tự động ghi nhận chi phí theo vị trí thực địa - giúp chuyến đi liền mạch và quyết toán minh bạch chỉ trong 3 phút.

## Problem

Các nhóm du lịch tự túc hiện nay phải dùng song song các ứng dụng riêng biệt. Quy trình bị xé vụn này khiến tin nhắn lịch trình dễ bị trôi, thành viên phải nhập đi nhập lại tên địa điểm nhiều lần, lãng quên các khoản chi nhỏ phát sinh khi đang di chuyển ngoài thực địa và mất nhiều thời gian đối chiếu, tranh cãi khi quyết toán nợ chéo cuối chuyến.

## Target Users

Nhóm bạn trẻ, học sinh, sinh viên hoặc đồng nghiệp trẻ từ 3 đến 8 người có thói quen đi du lịch tự túc, linh hoạt ngắn ngày (2–4 ngày).

## Solutions

TravelMate cung cấp nền tảng điều hành chuyến đi thời gian thực theo chu trình khép kín "All-in-one Contextual Loop". Ứng dụng kết nối liền mạch 3 mô-đun cốt lõi: Lịch trình cộng tác thời gian thực, Màn hình Live Trip Mode dẫn dắt 1-chạm mở trực tiếp Google Maps, và Ghi chi phí ngữ cảnh tự động điền sẵn tên địa điểm/thành viên kèm thuật toán tối ưu công nợ ròng để quyết toán nhanh.

---

## Cấu trúc dự án

```text
TravelMate/
├── .github/workflows/
│   ├── backend-ci.yml              # CI kiểm tra secret, typecheck, build & test Backend
│   └── android-apk-release.yml     # CI/CD build Android APK (EAS Build) & xuất bản GitHub Release
├── backend/
│   ├── migrations/                 # SQL migrations có version (001_initial_schema.sql, 002_backend_infra.sql)
│   ├── src/                        # Node.js 24 LTS + TypeScript + Express + WebSocket (/v1)
│   ├── tests/                      # Unit & PostgreSQL integration tests (Vitest + Supertest + PGlite)
│   ├── .env.example                # Mẫu biến môi trường backend (không chứa secret thật)
│   └── package.json
├── src/                            # Mã nguồn ứng dụng React Native (ghép từ các nhánh Mobile)
├── assets/                         # Ảnh giao diện và mockup Figma
├── docs/
│   ├── api_document.md             # API Contract /v1 (REST + Offline Sync + WebSocket)
│   ├── database_schema.md          # Thiết kế schema PostgreSQL
│   ├── backend_architecture_and_cicd.md  # Tài liệu kiến trúc Backend, CSDL & CI/CD
│   ├── detail_document.md          # Đặc tả sản phẩm chi tiết
│   └── plan.md                     # Kế hoạch triển khai MVP
├── App.js                          # Điểm vào ứng dụng Expo
├── app.json                        # Cấu hình Expo & release version Android (API 33+)
├── eas.json                        # Cấu hình EAS Build tạo file APK độc lập
├── render.yaml                     # Blueprint triển khai Backend trên Render
├── index.html                      # Trang giới thiệu dự án (Landing Page)
├── AI_ASSISTANCE.md                # Ghi nhận minh bạch việc sử dụng AI
└── README.md
```

---

## 1. Chạy, Kiểm thử & Triển khai Backend (`backend/`)

### Yêu cầu
- **Node.js 24 LTS** (hoặc `>= 22.0.0`) và **`pnpm`** (`10.30.3`, đồng nhất với toàn dự án).
- PostgreSQL trên **Neon** (khuyến nghị dùng branch riêng cho dev/test, không chạy seed/test trên branch `production`).

### Cài đặt & Cấu hình môi trường
1. Tạo file môi trường cục bộ từ mẫu (file `.env` đã bị bỏ qua trong `.gitignore`):
   ```bash
   cd backend
   cp .env.example .env
   ```
2. Sinh khóa mã hóa 32-byte (64 ký tự hex) cho `AUTH_CACHE_ENCRYPTION_KEY`:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
3. Điền `DATABASE_URL` (pooled connection string từ Neon) và `AUTH_CACHE_ENCRYPTION_KEY` vào `backend/.env`.
4. Cài dependencies:
   ```bash
   pnpm install
   ```

### Chạy Migration, Seed dữ liệu test, Build & Start
```bash
cd backend

# Áp dụng SQL migrations (001 + 002) lên DATABASE_URL
pnpm run migrate

# (Tùy chọn - chỉ dùng cho dev/staging) Tạo bộ dữ liệu & tài khoản test mẫu (3 thành viên + 1 trip Đà Lạt)
pnpm run seed

# Kiểm tra kiểu, biên dịch TypeScript và chạy server
pnpm run typecheck
pnpm run build
pnpm run start        # Hoặc `pnpm run dev` để hot-reload
```
> Cũng có thể chạy trực tiếp từ thư mục gốc bằng các lệnh `pnpm backend:install`, `pnpm backend:migrate`, `pnpm backend:seed`, `pnpm backend:typecheck`, `pnpm backend:build`, `pnpm start:backend`, `pnpm backend:test`.
- Endpoint kiểm tra sức khỏe server: `GET http://localhost:3000/v1/health`
- Base URL REST API: `http://localhost:3000/v1` (chi tiết trong [docs/api_document.md](docs/api_document.md))
- WebSocket Realtime: `ws://localhost:3000/v1/realtime` (xác thực qua `POST /v1/realtime-ticket`)

### Chạy bộ kiểm thử tự động (Unit & Integration Tests)
Bộ test chạy trực tiếp với engine PostgreSQL thật (PGlite), không cần cấu hình DB bên ngoài:
```bash
cd backend
pnpm test
```

### Dịch vụ Backend đang chạy trực tuyến (Render + Neon)
- **Base URL REST API:** `https://travelmate-backend-u841.onrender.com/v1`
- **Health Check:** `GET https://travelmate-backend-u841.onrender.com/v1/health`
- **WebSocket Realtime:** `wss://travelmate-backend-u841.onrender.com/v1/realtime`
- **Tạo phiên tài khoản khách (Guest Auth) để kiểm thử trực tiếp:**
  ```bash
  curl -X POST https://travelmate-backend-u841.onrender.com/v1/auth/guest \
    -H "Content-Type: application/json" \
    -H "Idempotency-Key: 11111111-1111-4111-8111-111111111111" \
    -d '{"displayName":"QA Tester","deviceId":"22222222-2222-4222-8222-222222222222"}'
  ```
  *(Lưu ý: dịch vụ chạy trên Render Free plan, lần gọi đầu tiên sau thời gian nghỉ có thể mất ~20–40 giây để khởi động lại.)*

### Triển khai lên Render + Neon
1. Provision PostgreSQL trên Neon (xem lệnh Neon CLI trong `docs/plan.md`).
2. Trên **Render**, tạo mới bằng **Blueprint** trỏ tới file `render.yaml` ở thư mục gốc repo.
3. Cấu hình các biến môi trường bí mật trên Render Dashboard (không commit vào repo):
   - `DATABASE_URL`: Pooled PostgreSQL connection string của Neon.
   - `AUTH_CACHE_ENCRYPTION_KEY`: Chuỗi 64 ký tự hex ngẫu nhiên.
4. Render tự chạy `corepack enable && pnpm install --frozen-lockfile && pnpm run build`, khởi động server (tự áp dụng migration) và giám sát `/v1/health`.

---

## 2. Chạy ứng dụng Mobile & Build Android APK (API Level 33+)

### Chạy phát triển bằng Expo Go
1. Cài Node.js, `pnpm` và ứng dụng Expo Go trên điện thoại.
2. Tại thư mục gốc dự án (khi mã nguồn giao diện trong `src/` đã được merge):
   ```bash
   pnpm install
   pnpm start
   ```
3. Quét mã QR bằng Expo Go (điện thoại và máy tính cùng mạng Wi-Fi).

### Tự động đóng gói APK qua EAS Build & GitHub Actions
- Cấu hình phiên bản phát hành nằm tại `app.json` (`version`, `android.versionCode`, `android.package`) và `eas.json` (`android.buildType: "apk"`).
- Mục tiêu tương thích: `minSdk 24` (Android 7.0+), kiểm thử trên **Android 13 (API Level 33)** và **Android 16 (API Level 36)**.
- Để kích hoạt pipeline tự động xuất file APK và đăng tải lên GitHub Releases:
  1. Thêm secret `EXPO_TOKEN` trong GitHub Repo → `Settings → Secrets and variables → Actions`.
  2. Gắn tag phát hành và push (ví dụ: `git tag v1.0.0 && git push origin v1.0.0`) hoặc chạy thủ công workflow **Android APK Build & Release** trên tab Actions.
- Chi tiết kiến trúc Backend, CSDL và CI/CD xem tại [docs/backend_architecture_and_cicd.md](docs/backend_architecture_and_cicd.md).
