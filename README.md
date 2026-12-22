# TravelMate

TravelMate là ứng dụng điều hành du lịch nhóm all-in-one, tự động kết nối lịch trình, điều hướng 1 chạm và tự động ghi nhận chi phí theo vị trí thực địa - giúp chuyến đi liền mạch và quyết toán minh bạch chỉ trong 3 phút.

## Problem

Các nhóm du lịch tự túc hiện nay phải dùng song song các ứng dụng riêng biệt. Quy trình bị xé vụn này khiến tin nhắn lịch trình dễ bị trôi, thành viên phải nhập đi nhập lại tên địa điểm nhiều lần, lãng quên các khoản chi nhỏ phát sinh khi đang di chuyển ngoài thực địa và mất nhiều thời gian đối chiếu, tranh cãi khi quyết toán nợ chéo cuối chuyến.

## Target Users

Nhóm bạn trẻ, học sinh, sinh viên hoặc đồng nghiệp trẻ từ 3 đến 8 người có thói quen đi du lịch tự túc, linh hoạt ngắn ngày (2–4 ngày).

## Solutions

TravelMate cung cấp nền tảng điều hành chuyến đi thời gian thực theo chu trình khép kín "All-in-one Contextual Loop". Ứng dụng kết nối liền mạch 3 mô-đun cốt lõi: Lịch trình cộng tác thời gian thực, Màn hình Live Trip Mode dẫn dắt 1-chạm mở trực tiếp Google Maps, và Ghi chi phí ngữ cảnh tự động điền sẵn tên địa điểm/thành viên kèm thuật toán tối ưu công nợ ròng để quyết toán nhanh.


## Chạy ứng dụng bằng Expo Go

Ứng dụng React Native + Expo được cấu hình tại thư mục gốc. Trang chủ tải chuyến đi minh họa từ backend; các màn hình khác hiện là UI mẫu.

1. Cài Node.js, pnpm và ứng dụng Expo Go trên điện thoại.
2. Tại thư mục gốc dự án, chạy `pnpm install`.
3. Chạy `pnpm start`.
4. Quét mã QR hiển thị trong terminal bằng Expo Go. Điện thoại và máy tính cần cùng mạng Wi-Fi.


## Chạy API demo và kiểm thử trên điện thoại

Server demo riêng cung cấp endpoint chỉ đọc cho chuyến đi minh họa; dữ liệu được seed vào PostgreSQL trên Neon branch dev/test và app lấy dữ liệu qua API. Endpoint demo tự tắt khi `NODE_ENV=production`.

1. Chạy `pnpm install` và `npm ci --prefix backend` tại thư mục gốc.
2. Tạo `.env` từ `.env.example` nếu chưa có; nếu `.env` đã tồn tại, giữ nguyên và bổ sung các biến còn thiếu. Đặt `DATABASE_URL` trỏ đến Neon branch dev/test, không dùng production.
3. Tạo schema và dữ liệu mẫu bằng `pnpm demo:migrate` rồi `pnpm backend:seed`.
4. Mở terminal thứ nhất, chạy `pnpm start:demo`. API lắng nghe trên cổng `3001` và mạng LAN; kiểm tra `http://localhost:3001/health`.
5. Mở terminal thứ hai, chạy `pnpm start` và quét QR bằng Expo Go trên điện thoại. Điện thoại và máy tính phải cùng mạng Wi-Fi; nếu tự nhận diện địa chỉ API không hoạt động, đặt `EXPO_PUBLIC_API_URL=http://<IPv4-máy-tính>:3001` trong `.env` rồi khởi động lại Expo.

Trang chủ hiển thị trạng thái tải/lỗi và có nút thử kết nối lại. Các màn onboarding, khảo sát, hồ sơ, cài đặt và xác thực hiện là giao diện mẫu; ứng dụng chưa kết nối các màn hình này với API xác thực của Task 2.

---


Chọn **Chuyến đi → Mở hành trình trực tiếp** để mở [Live Trip Mode](docs/live-trip.md). Tiến độ và chi phí được lưu trên máy. Dùng bản cài Android riêng để kiểm thử geofencing nền. Chạy `pnpm test` và `pnpm typecheck` với Node.js 22.13+ hoặc 24. Chạy `pnpm test:web` với Chrome để kiểm tra giao diện.


Tab **Chi phí** lưu chi phí bằng SQLite. Khi để trống `EXPO_PUBLIC_SYNC_API_URL`, hàng đợi sử dụng server giả lập. API demo không hỗ trợ đồng bộ. API `/v1/sync` của Task 2 cần xác thực và chưa được nối với hàng đợi này.

### Điểm tích hợp Phase 3

Màn hình Chuyến đi và Live Trip đọc cùng lịch trình từ `src/features/trips/temporaryItinerary.ts`. Khi chưa có tiến độ cục bộ, ứng dụng dùng bốn điểm mẫu ở Đà Lạt. Có thể mở hành trình mà không cần server demo.

Khi triển khai Phase 3, thay bộ đọc tạm bằng nguồn dữ liệu theo tripId, cập nhật cả phần lưu tiến độ trong `live-trip/useTrip.ts` và thay màn hình chỉ xem trong `trips/TripsScreen.tsx`. Trang chủ vẫn đọc API demo. Live Trip và tab Chi phí dùng chung biểu mẫu, sổ SQLite và hàng đợi. Trước khi dùng chuyến thật, thay mã chuyến mẫu trong `useLiveExpenses.ts` bằng tripId đã xác thực và ánh xạ điểm dừng theo ID của server.

Để thử mất mạng, lỗi 503, xung đột 409 hoặc đặt lại sổ mẫu, đặt `EXPO_PUBLIC_SHOW_SYNC_DEBUG=true` trong `.env` rồi khởi động lại Expo ở chế độ phát triển. Các nút này chỉ hiện khi dùng đồng bộ giả lập. `EXPO_PUBLIC_API_URL` chỉ dùng để đọc dữ liệu Trang chủ.

## Cấu trúc dự án

```text
TravelMate/
├── index.js                 # Khởi động Expo và thiết lập SafeAreaProvider
├── src/
│   ├── App.tsx              # Điều hướng giữa các màn hình
│   ├── shared/              # Thành phần giao diện và bảng màu dùng chung
│   └── features/
│       ├── auth/            # Đăng nhập, đăng ký, xác nhận và đăng xuất
│       ├── home/            # Trang chủ, hook và API đọc chuyến đi mẫu
│       ├── onboarding/      # Giới thiệu và khảo sát
│       ├── profile/
│       ├── settings/
│       ├── expenses/        # Chi phí, chia tiền, lưu trữ, đồng bộ và VietQR
│       └── live-trip/       # Hành trình, bản đồ, GPS và thông báo
├── tests/                   # expenses, live-trip và kiểm thử giao diện e2e
├── backend/
│   ├── src/
│   │   ├── modules/         # Route và service theo nghiệp vụ
│   │   ├── demo/            # Kết nối, schema và dữ liệu mẫu của demo-server.ts
│   │   ├── db/              # Truy cập PostgreSQL và PGlite
│   │   ├── middleware/
│   │   ├── scripts/
│   │   └── utils/
│   ├── migrations/
│   └── tests/
├── assets/screenshots/
│   ├── design/              # Thiết kế màn hình ban đầu
│   ├── expenses/            # Chi phí, đồng bộ, VietQR và kết quả kiểm thử
│   └── live-trip/           # Bản đồ và hành trình trực tiếp
├── docs/
└── index.html               # Trang giới thiệu
```

Đặt màn hình, hook và mã xử lý cùng tính năng trong một thư mục con của `src/features/`. Chuyển phần được nhiều tính năng sử dụng sang `src/shared/`. Ví dụ, để sửa cách trang chủ tải chuyến đi, xem `HomeScreen.tsx`, `useDemoTrip.ts` và `api.ts` trong `src/features/home/`.

### Cập nhật ảnh màn hình

Chạy `pnpm screenshots` với Chrome để chụp lại 8 màn hình trong `assets/screenshots/live-trip/`. Lệnh này ghi đè bộ ảnh hiện tại. Dùng `pnpm test:web` để kiểm thử mà vẫn giữ nguyên ảnh. Các ảnh thiết kế và ảnh chi phí được quản lý thủ công.

## 1. Chạy, Kiểm thử & Triển khai Backend (`backend/`)

### Yêu cầu
- **Node.js 24 LTS** (hoặc `>= 22.0.0`) và `npm` (hoặc `pnpm`).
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
   npm install
   ```

### Chạy Migration, Seed dữ liệu test, Build & Start
```bash
cd backend

# Áp dụng SQL migrations (001 + 002) lên DATABASE_URL
npm run migrate

# (Tùy chọn - chỉ dùng cho dev/staging) Tạo bộ dữ liệu & tài khoản test mẫu (3 thành viên + 1 trip Đà Lạt)
npm run seed

# Kiểm tra kiểu, biên dịch TypeScript và chạy server
npm run typecheck
npm run build
npm run start        # Hoặc `npm run dev` để hot-reload
```
- Endpoint kiểm tra sức khỏe server: `GET http://localhost:3000/v1/health`
- Base URL REST API: `http://localhost:3000/v1` (chi tiết trong [docs/api_document.md](docs/api_document.md))
- WebSocket Realtime: `ws://localhost:3000/v1/realtime` (xác thực qua `POST /v1/realtime-ticket`)

### Chạy bộ kiểm thử tự động (Unit & Integration Tests)
Bộ test chạy trực tiếp với engine PostgreSQL thật (PGlite), không cần cấu hình DB bên ngoài:
```bash
cd backend
npm test
```

### Triển khai lên Render + Neon
1. Provision PostgreSQL trên Neon (xem lệnh Neon CLI trong `docs/plan.md`).
2. Trên **Render**, tạo mới bằng **Blueprint** trỏ tới file `render.yaml` ở thư mục gốc repo.
3. Cấu hình các biến môi trường bí mật trên Render Dashboard (không commit vào repo):
   - `DATABASE_URL`: Pooled PostgreSQL connection string của Neon.
   - `AUTH_CACHE_ENCRYPTION_KEY`: Chuỗi 64 ký tự hex ngẫu nhiên.
4. Render tự chạy `npm ci && npm run build`, khởi động server (tự áp dụng migration) và giám sát `/v1/health`.

---

## 2. Chạy ứng dụng Mobile & Build Android APK (API Level 33+)

### Chạy phát triển bằng Expo Go
1. Cài Node.js, `pnpm` và ứng dụng Expo Go trên điện thoại.
2. Tại thư mục gốc dự án (khi thư mục `screens/` đã được merge):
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

