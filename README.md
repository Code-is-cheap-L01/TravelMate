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

Trang chủ hiển thị trạng thái tải/lỗi và có nút thử kết nối lại. Luồng tài khoản khách sử dụng backend chính ở cổng 3000. Dữ liệu chuyến đi mẫu không thuộc tài khoản vừa tạo.

---


Chọn **Chuyến đi → Mở hành trình trực tiếp** để mở [Live Trip Mode](docs/live-trip.md). Tiến độ và chi phí được lưu trên máy. Dùng bản cài Android riêng để kiểm thử geofencing nền. Chạy `pnpm test` và `pnpm typecheck` với Node.js 22.13+ hoặc 24. Chạy `pnpm test:web` với Chrome để kiểm tra giao diện.


### Đồng bộ ngoại tuyến cho tài khoản khách

Sau khi tạo tài khoản khách, mở **Chuyến đi → Tạo chuyến đi**. Đợi chuyến mới đồng bộ lần đầu để nhận danh sách thành viên. Bạn có thể thêm điểm dừng ngày đầu, đánh dấu hoàn thành, ghi chi phí chia đều và sửa số tiền của khoản mình tạo. Mỗi mục có thể có một thay đổi đang chờ xử lý.

Ứng dụng lưu dữ liệu đã tải và hàng đợi trong cùng một lần ghi SQLite theo địa chỉ API và tài khoản. Khi có mạng trở lại, ứng dụng gửi tối đa 50 thay đổi mỗi lượt qua `POST /v1/sync` và tải lại toàn bộ dữ liệu qua `GET /v1/sync/snapshot`. Nếu mất phản hồi, lần gửi lại dùng cùng mã thao tác để tránh tạo trùng. Khi gặp xung đột, kiểm tra hai giá trị rồi chọn giữ bản máy chủ hoặc ghi đè bằng bản trên máy.

Để thử trên Android hoặc iOS, tải chuyến đi, bật chế độ máy bay, ghi một khoản chi rồi đóng hẳn và mở lại ứng dụng. Kiểm tra số thay đổi chờ gửi, bật mạng và chờ số này về 0. Có thể bấm **Đồng bộ ngay** để thử lại. Tránh đăng xuất khi còn thay đổi trên máy vì tài khoản khách chưa hỗ trợ khôi phục.

Sổ chi phí mẫu Đà Lạt và Live Trip dùng kho SQLite riêng. Khi để trống `EXPO_PUBLIC_SYNC_API_URL`, sổ mẫu sử dụng máy chủ giả lập. Biến này chỉ áp dụng cho sổ mẫu.

### Điểm tích hợp Phase 3

Ở chế độ mẫu, màn hình Chuyến đi và Live Trip đọc cùng lịch trình từ `src/features/trips/temporaryItinerary.ts`. Khi chưa có tiến độ cục bộ, ứng dụng dùng bốn điểm mẫu ở Đà Lạt. Có thể mở hành trình mà không cần server demo.

Khi triển khai Phase 3, thay bộ đọc tạm bằng nguồn dữ liệu theo tripId, cập nhật cả phần lưu tiến độ trong `live-trip/useTrip.ts` và thay màn hình chỉ xem trong `trips/TripsScreen.tsx`. Trang chủ mẫu đọc API demo. Live Trip và sổ mẫu dùng chung biểu mẫu, sổ SQLite và hàng đợi. Trước khi dùng chuyến thật, thay mã chuyến mẫu trong `useLiveExpenses.ts` bằng tripId đã xác thực và ánh xạ điểm dừng theo ID của server.

Để thử mất mạng, lỗi 503, xung đột 409 hoặc đặt lại sổ mẫu, đặt `EXPO_PUBLIC_SHOW_SYNC_DEBUG=true` trong `.env` rồi khởi động lại Expo ở chế độ phát triển. Các nút này chỉ hiện khi dùng đồng bộ giả lập. `EXPO_PUBLIC_API_URL` chỉ dùng để đọc dữ liệu Trang chủ.

### Tài khoản khách

1. Chạy `npm ci --prefix backend` nếu chưa cài phụ thuộc, sau đó chạy `pnpm start:backend` ở thư mục gốc. Backend chính lắng nghe trên cổng 3000. Chạy thêm `pnpm start:demo` nếu cần dữ liệu mẫu cho Trang chủ.
2. Nếu không dùng PostgreSQL từ xa, đặt `DATABASE_URL=pglite://.local/travelmate` trong `backend/.env` để giữ dữ liệu khi khởi động lại backend. Nếu bỏ trống, PGlite chạy trong bộ nhớ và tài khoản sẽ mất khi dừng server.
3. Mở **Hồ sơ → Tạo tài khoản khách**, nhập tên từ 1–40 ký tự. Dùng **Đổi tên hiển thị** để cập nhật tài khoản và **Cài đặt → Đăng xuất** để xóa phiên trên thiết bị.
4. Android và iOS lưu phiên trong Expo SecureStore theo địa chỉ API. Trình duyệt chỉ giữ phiên trong bộ nhớ đến khi tải lại trang. Dùng HTTPS cho dịch vụ triển khai. Khi đổi địa chỉ API, phiên của địa chỉ cũ không được gửi sang địa chỉ mới.

MVP không hỗ trợ đăng nhập email, OTP hoặc khôi phục tài khoản khách sau khi mất token. Backend chưa có endpoint thu hồi phiên khi đăng xuất. Các lệnh gọi API chính làm mới token khi gần hết hạn hoặc sau HTTP 401. Nếu mất mạng, app giữ phiên đã lưu để thử lại sau.

Chạy `pnpm test:api` để kiểm tra với PGlite tạm và `pnpm test:auth:web` để kiểm tra tài khoản, tạo chuyến và ghi chi phí khi mất mạng bằng Chrome.

### Điều hướng

- **Trang chủ** hiển thị chuyến đang chọn, điểm dừng tiếp theo và tổng chi. Chọn **Xem sổ chi phí** để mở danh sách hoặc **Ghi chi phí** để nhập ngay.
- **Chuyến đi** dùng để tạo, chọn chuyến và cập nhật điểm dừng. **Chi phí** hiển thị khoản mới nhất trước, kể cả các khoản đã lưu trên máy đang chờ gửi.
- Chạm thanh trạng thái kết nối để xem thời gian cập nhật và đồng bộ thủ công. Lỗi và xung đột tự mở để người dùng xử lý.
- **Hồ sơ** cho phép tạo tài khoản khách, đổi tên và vào cài đặt. Khi chưa tạo tài khoản, Trang chủ đọc dữ liệu mẫu từ API. Lịch trình và sổ Đà Lạt trên thiết bị dùng dữ liệu mẫu riêng và có thể mở khi API không phản hồi.

### Hệ thống giao diện

- `src/shared/theme.ts` định nghĩa màu, kiểu chữ Inter, khoảng cách và bán kính góc. Dùng `colors.background` cho nền trang, `colors.surface` cho thẻ và hộp thoại, `colors.onPrimary` cho chữ trên nền chính.
- `src/App.tsx` tải Inter một lần. Dùng `typography.title` cho tiêu đề trang, `section` cho đề mục, `body` cho nội dung, `caption` cho ghi chú. Dùng `spacing` và `radius` khi tạo kiểu cho màn hình mới.
- `src/shared/Primitives.tsx` cung cấp Page, Card, SectionTitle, Button và TextField. Truyền `loading` vào Button khi chờ lưu để ngăn bấm lặp. TextField hỗ trợ nhãn, trạng thái focus và thông báo lỗi qua `error`.
- Chạy `pnpm test:web` để kiểm tra giao diện trên Chrome, bao gồm nhãn tab và nút thêm chi phí ở chiều rộng 320 px.

### Mô hình dữ liệu

- Dùng `import type` từ `src/models/` cho dữ liệu đầy đủ của API v1. `Stop.scheduledAt` có thể là `null`. Live Trip dùng `ScheduledStop` khi đã có giờ. Giữ nguyên ngày lịch của chuyến, múi giờ và số tiền VND nguyên.
- Trang chủ dùng `features/home/demoTrip.ts` để chuyển `dayNumber` thành `day` và `isOwner` thành `role`. Không tự tạo những trường API demo không trả về.
- Sổ SQLite dùng `features/expenses/localModels.ts`. Giữ tên `activityId` và `splits` cho dữ liệu cũ. Khi nối backend, chỉ dùng `stopId` sau khi xác định đúng điểm dừng trong cùng chuyến. ID mẫu cục bộ không phải UUID server.
- Sau khi cài phụ thuộc frontend và backend, chạy `pnpm typecheck:models` để đối chiếu năm model với kiểu phản hồi trong backend. Chạy `pnpm test` để kiểm tra chuyển đổi dữ liệu mẫu và khả năng đọc lịch trình cũ.

### API Client và Zustand

- `src/api/index.ts` cung cấp `api.auth`, `api.trips`, `api.expenses` và `api.sync`. Đặt `EXPO_PUBLIC_API_BASE_URL` cho backend chính, mặc định dùng máy chạy Expo ở cổng 3000 và đường dẫn `/v1`. Địa chỉ có thể có hoặc không có hậu tố `/v1`. API demo dùng cổng 3001 với kết nối riêng.
- Khi ghi dữ liệu, giữ cùng khóa idempotency cho các lần thử lại của cùng thao tác. Client gửi phiên bản khoản chi bằng `If-Match` khi sửa hoặc xóa. Yêu cầu hết hạn sau 15 giây.
- `useAuthStore` cung cấp phiên hiện tại cho ứng dụng. Mọi thao tác lưu và thay đổi phiên đi qua `sessions` trong `src/api/index.ts`.
- `useTripStore` chia sẻ tiến độ giữa Chuyến đi và Live Trip. Dữ liệu Trang chủ từ API demo được giữ riêng vì khác ID.
- `useExpenseStore` chia sẻ sổ chi phí giữa các màn hình sau khi ghi SQLite. Để trống `EXPO_PUBLIC_SYNC_API_URL` khi dùng dữ liệu mẫu. Bộ chuyển đổi thử nghiệm này không gửi token của API chính. Việc chuyển hàng đợi cục bộ sang giao thức `/v1/sync` thuộc bước 4.
- Chạy `pnpm test:api` sau khi cài phụ thuộc frontend và backend. Bài kiểm thử dựng server trên localhost với PGlite tạm, không cần dịch vụ PostgreSQL bên ngoài.

## Cấu trúc dự án

```text
TravelMate/
├── index.js                 # Khởi động Expo và thiết lập SafeAreaProvider
├── src/
│   ├── App.tsx              # Điều hướng giữa các màn hình
│   ├── api/                 # HTTP, phiên khách, chuyến đi, chi phí và đồng bộ
│   ├── storage/             # SQLite theo tài khoản và hàng đợi đồng bộ API v1
│   ├── store/               # Zustand: phiên, hành trình, sổ chi phí
│   ├── models/              # User, Trip, Member, Stop, Expense và Allocation
│   ├── shared/              # Thành phần giao diện và bảng màu dùng chung
│   └── features/
│       ├── auth/            # Phiên khách, đổi tên, lưu phiên và đăng xuất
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

