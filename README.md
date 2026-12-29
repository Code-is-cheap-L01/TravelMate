# TravelMate

TravelMate là ứng dụng điều hành du lịch nhóm all-in-one, tự động kết nối lịch trình, điều hướng 1 chạm và tự động ghi nhận chi phí theo vị trí thực địa - giúp chuyến đi liền mạch và quyết toán minh bạch chỉ trong 3 phút.

## Problem

Các nhóm du lịch tự túc hiện nay phải dùng song song các ứng dụng riêng biệt. Quy trình bị xé vụn này khiến tin nhắn lịch trình dễ bị trôi, thành viên phải nhập đi nhập lại tên địa điểm nhiều lần, lãng quên các khoản chi nhỏ phát sinh khi đang di chuyển ngoài thực địa và mất nhiều thời gian đối chiếu, tranh cãi khi quyết toán nợ chéo cuối chuyến.

## Target Users

Nhóm bạn trẻ, học sinh, sinh viên hoặc đồng nghiệp trẻ từ 3 đến 8 người có thói quen đi du lịch tự túc, linh hoạt ngắn ngày (2–4 ngày).

## Solutions

TravelMate cung cấp nền tảng điều hành chuyến đi thời gian thực theo chu trình khép kín "All-in-one Contextual Loop". Ứng dụng kết nối liền mạch 3 mô-đun cốt lõi: Lịch trình cộng tác thời gian thực, Màn hình Live Trip Mode dẫn dắt 1-chạm mở trực tiếp Google Maps, và Ghi chi phí ngữ cảnh tự động điền sẵn tên địa điểm/thành viên kèm thuật toán tối ưu công nợ ròng để quyết toán nhanh.


## Chạy ứng dụng bằng Expo Go

Ứng dụng React Native + Expo được cấu hình tại thư mục gốc. Trang chủ, lịch trình, Live Trip và chi phí dùng chung chuyến đi theo tài khoản.

1. Cài Node.js, pnpm và ứng dụng Expo Go trên điện thoại.
2. Tại thư mục gốc dự án, chạy `pnpm install`.
3. Cấu hình và khởi động backend theo hướng dẫn bên dưới, sau đó chạy `pnpm start` trong terminal khác.
4. Quét mã QR hiển thị trong terminal bằng Expo Go. Điện thoại và máy tính cần cùng mạng Wi-Fi.


## Kết nối ứng dụng với backend

Cài phụ thuộc bằng `npm ci --prefix backend`. Để giữ dữ liệu cục bộ sau khi dừng máy chủ, đặt `DATABASE_URL=pglite://.local/travelmate` trong `backend/.env`. Chạy `pnpm start:backend`. Mặc định ứng dụng kết nối với máy chạy Expo qua cổng 3000. Có thể đặt `EXPO_PUBLIC_API_BASE_URL=http://192.168.1.10:3000/v1` trong `.env` ở thư mục gốc, thay địa chỉ ví dụ bằng IP LAN của máy chạy backend và khởi động lại Expo. Dùng HTTPS khi triển khai.

### Đồng bộ ngoại tuyến theo tài khoản

Sau khi tạo tài khoản khách, mở **Chuyến đi → Tạo chuyến đi**. Đợi chuyến mới đồng bộ lần đầu để nhận danh sách thành viên. Bạn có thể thêm điểm dừng cho từng ngày, đánh dấu hoàn thành, ghi chi phí chia đều và sửa số tiền của khoản mình tạo. Mỗi mục có thể có một thay đổi đang chờ xử lý.

Ứng dụng lưu dữ liệu đã tải và hàng đợi trong cùng một lần ghi SQLite theo địa chỉ API và tài khoản. Khi có mạng trở lại, ứng dụng gửi tối đa 50 thay đổi mỗi lượt qua `POST /v1/sync` và tải lại toàn bộ dữ liệu qua `GET /v1/sync/snapshot`. Nếu mất phản hồi, lần gửi lại dùng cùng mã thao tác để tránh tạo trùng. Khi gặp xung đột, kiểm tra hai giá trị rồi chọn giữ bản máy chủ hoặc ghi đè bằng bản trên máy.

Để thử trên Android hoặc iOS, tải chuyến đi, bật chế độ máy bay, ghi một khoản chi rồi đóng hẳn và mở lại ứng dụng. Kiểm tra số thay đổi chờ gửi, bật mạng và chờ số này về 0. Có thể bấm **Đồng bộ ngay** để thử lại. Tránh đăng xuất khi còn thay đổi trên máy vì tài khoản khách chưa hỗ trợ khôi phục.

### Lịch trình cộng tác

Mở **Chuyến đi** để tạo chuyến hoặc nhập mã mời. Trong biểu mẫu điểm dừng, nhập tên rồi chọn **Tìm theo tên** để tra cứu qua Photon. Hoặc chọn **Chọn trên bản đồ** và chạm để ghim hay dùng vị trí hiện tại. Có thể lưu tên mà không ghim. Để hiển thị các điểm cũ trên bản đồ, mở từng điểm, chọn vị trí và lưu. Mỗi chuyến có lịch theo ngày, chế độ xem theo giờ, kéo thả, chia sẻ qua mã QR và hành trình trực tiếp. Xem [hướng dẫn Task 3](docs/TASK3_MODULE1_LICH_TRINH.md) để chạy thử với hai tài khoản.

### Đăng nhập và tài khoản khách

Chọn **Đăng ký** để tạo tài khoản bằng tên, email và mật khẩu từ 8 đến 128 ký tự. Sau đó dùng **Đăng nhập** trên thiết bị khác. Tài khoản khách có thể chọn **Hồ sơ → Nâng cấp tài khoản** để giữ nguyên mã người dùng, các chuyến đi và chi phí. Chỉ nâng cấp bằng email chưa đăng ký. Ứng dụng chưa xác minh quyền sở hữu email và chưa hỗ trợ đặt lại mật khẩu.

Để thử bằng backend cục bộ, khởi động lại server để áp dụng migration 003. Dùng dữ liệu thử ở môi trường phát triển. Máy chủ triển khai cần HTTPS.

### Phiên khách

1. Chọn **Bắt đầu khám phá** để điền khảo sát hoặc chọn **Tạo tài khoản khách**, nhập tên từ 1–40 ký tự. Dùng **Đổi tên hiển thị** để cập nhật tài khoản và **Cài đặt → Đăng xuất** để xóa phiên trên thiết bị.
2. Android và iOS lưu phiên trong Expo SecureStore theo địa chỉ API. Trình duyệt chỉ giữ phiên trong bộ nhớ đến khi tải lại trang. Dùng HTTPS cho dịch vụ triển khai. Khi đổi địa chỉ API, phiên của địa chỉ cũ không được gửi sang địa chỉ mới.

Khi đăng xuất, ứng dụng yêu cầu máy chủ thu hồi phiên trên thiết bị này và xóa phiên cục bộ. Nếu không thể kết nối, chỉ phiên cục bộ bị xóa. Các lệnh gọi API chính làm mới token khi gần hết hạn hoặc sau HTTP 401. Nếu mất mạng, app giữ phiên đã lưu để thử lại sau.

Chạy `pnpm test:api` để kiểm tra với PGlite tạm và `pnpm test:auth:web` để kiểm tra tài khoản, tạo chuyến và ghi chi phí khi mất mạng bằng Chrome.

### Điều hướng

- **Trang chủ** hiển thị chuyến đang chọn, điểm dừng tiếp theo và tổng chi. Chọn **Xem sổ chi phí** để mở danh sách hoặc **Ghi chi phí** để nhập ngay.
- **Chuyến đi** dùng để tạo, chọn chuyến và cập nhật điểm dừng. **Chi phí** hiển thị khoản mới nhất trước, kể cả các khoản đã lưu trên máy đang chờ gửi.
- Chạm thanh trạng thái kết nối để xem thời gian cập nhật và đồng bộ thủ công. Lỗi và xung đột tự mở để người dùng xử lý.
- **Hồ sơ** cho phép đổi tên, cập nhật sở thích và cài nhắc lịch. Trên Android và iOS, người dùng có thể lưu thông tin nhận tiền của mình trong SecureStore. Đăng xuất sẽ xóa thông tin ngân hàng đã lưu.
- **Chi phí → Quyết toán** hiển thị số dư tạm tính khi mất mạng. Khi số dư khớp với máy chủ và mọi thay đổi chi phí đã đồng bộ, người dùng có thể tạo VietQR. Kiểm tra tên, tài khoản và số tiền trong ứng dụng ngân hàng. TravelMate không thực hiện hoặc xác nhận thanh toán.

### Hệ thống giao diện

- `src/shared/theme.ts` định nghĩa màu, kiểu chữ Inter, khoảng cách và bán kính góc. Dùng `colors.background` cho nền trang, `colors.surface` cho thẻ và hộp thoại, `colors.onPrimary` cho chữ trên nền chính.
- `src/App.tsx` tải Inter một lần. Dùng `typography.title` cho tiêu đề trang, `section` cho đề mục, `body` cho nội dung, `caption` cho ghi chú. Dùng `spacing` và `radius` khi tạo kiểu cho màn hình mới.
- [src/shared/pilot](src/shared/pilot/index.ts) cung cấp các thành phần giao diện dùng chung. `Layout.tsx` định nghĩa Page, Card, PageHeading và SectionTitle. `Controls.tsx` định nghĩa Button, SegmentTabs và TextField. Truyền `loading` vào Button khi chờ lưu để ngăn bấm lặp. TextField hỗ trợ nhãn, trạng thái focus và thông báo lỗi qua `error`.
- Chạy `pnpm test:web` để kiểm tra giao diện trên Chrome, bao gồm nhãn tab ở chiều rộng 320 px.

### Dữ liệu ứng dụng

- `src/api/index.ts` cung cấp API v1 cho tài khoản, chuyến đi, chi phí và đồng bộ. `src/store/AccountProvider.tsx` quản lý kết nối và cập nhật khi có thay đổi từ thành viên khác.
- `src/features/trips/accountView.ts` kết hợp bản dữ liệu máy chủ với thay đổi đang chờ gửi. Khi chưa chọn chuyến, ứng dụng ưu tiên chuyến đang diễn ra, tiếp đến chuyến sắp tới gần nhất và cuối cùng là chuyến vừa kết thúc.
- `pnpm typecheck:models` đối chiếu model với backend. Dữ liệu mô phỏng cũ nằm trong `tests/fixtures/`. Máy chủ demo riêng trong `backend/src/demo/` chỉ phục vụ phát triển.

## Cấu trúc dự án

```text
TravelMate/
├── index.js                 # Khởi động Expo và thiết lập SafeAreaProvider
├── src/
│   ├── App.tsx              # Điều hướng giữa các màn hình
│   ├── api/                 # HTTP, phiên khách, chuyến đi, chi phí và đồng bộ
│   ├── storage/             # SQLite theo tài khoản và hàng đợi đồng bộ API v1
│   ├── store/               # Zustand và AccountProvider
│   ├── models/              # User, Trip, Member, Stop, Expense và Allocation
│   ├── monitoring/          # Firebase và chỉ số vận hành
│   ├── shared/              # Thành phần giao diện và bảng màu dùng chung
│   │   └── pilot/           # Điều khiển, bố cục, phản hồi và chuyển động
│   └── features/
│       ├── auth/            # Phiên khách, đổi tên, lưu phiên và đăng xuất
│       ├── home/            # Tổng quan chuyến đang chọn
│       ├── trips/           # Lịch trình, thành viên và mã mời
│       ├── onboarding/      # Giới thiệu và khảo sát
│       ├── profile/
│       ├── settings/
│       ├── expenses/        # Chi phí, chia tiền, lưu trữ, đồng bộ và VietQR
│       └── live-trip/       # Hành trình, bản đồ, GPS và thông báo
├── tests/                   # API, model, chi phí, Live, monitoring, UI và E2E
│   └── fixtures/            # Dữ liệu và mô phỏng dùng trong kiểm thử
├── scripts/                 # Kiểm tra cấu hình và tạo biểu tượng Android
├── backend/
│   ├── src/
│   │   ├── modules/         # Route và service theo nghiệp vụ
│   │   ├── demo/            # server.ts, seed.ts, migrate.ts, kết nối và schema demo
│   │   ├── db/              # Truy cập PostgreSQL và PGlite
│   │   ├── middleware/
│   │   ├── scripts/
│   │   └── utils/
│   ├── migrations/
│   └── tests/
├── assets/                  # Biểu tượng, ảnh bìa và ảnh chụp màn hình
├── reports/                 # Báo cáo và bằng chứng kiểm thử
├── docs/
└── index.html               # Trang giới thiệu
```

Đặt màn hình, hook và mã xử lý cùng tính năng trong một thư mục con của `src/features/`. Chuyển phần được nhiều tính năng sử dụng sang `src/shared/`. Tổng quan chuyến đi nằm trong `src/features/home/AccountOverview.tsx`.

### Cập nhật ảnh màn hình

Chạy `pnpm screenshots` với Chrome để cập nhật [thư viện ảnh bước 9](assets/screenshots/step-9/README.md). Mở `assets/screenshots/step-9/index.html` để xem theo nhóm. Khi chụp, bản đồ tải các ô nền OpenStreetMap cho tọa độ thử. Chạy `pnpm test:web` để kiểm thử hai phiên mà không ghi ảnh.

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

# Áp dụng SQL migrations (001 + 002 + 003) lên DATABASE_URL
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

Backend đang sử dụng [Render tại Singapore](https://travelmate-backend-2rr4.onrender.com/v1/health). URL API là `https://travelmate-backend-2rr4.onrender.com/v1`. Service `travelmate-backend` triển khai thủ công từ nhánh `integration-task-3`. Sau khi push, chọn Manual Deploy trong Render và kiểm tra health trả HTTP 200 cùng `database: connected`. Giữ nguyên khóa mã hóa giữa các lần triển khai.

Chỉ thực hiện các bước sau khi tạo môi trường mới.

1. Provision PostgreSQL trên Neon (xem lệnh Neon CLI trong `docs/plan.md`).
2. Trên **Render**, tạo mới bằng **Blueprint** trỏ tới file `render.yaml` ở thư mục gốc repo.
3. Cấu hình các biến môi trường bí mật trên Render Dashboard (không commit vào repo):
   - `DATABASE_URL`: Pooled PostgreSQL connection string của Neon.
   - `AUTH_CACHE_ENCRYPTION_KEY`: Chuỗi 64 ký tự hex ngẫu nhiên.
4. Render chạy `npm ci --include=dev && npm run build`, khởi động server (tự áp dụng migration) và giám sát `/v1/health`.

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

Xem [kiểm tra trước khi tạo APK](docs/PRE_APK.md). Chạy `pnpm test:web` trước `pnpm test:map` để Metro tạo dữ liệu bản đồ.

### Đóng gói APK qua EAS Build và GitHub Actions

- Dự án [@thinkj07/travelmate](https://expo.dev/accounts/thinkj07/projects/travelmate) sử dụng mã gói `com.codeischeap.travelmate`. EAS giữ khóa ký Android. Giữ nguyên khóa cho các bản cập nhật.
- Chạy `node scripts/check-android.mjs --ci` để kiểm tra cấu hình và kết nối backend. Cả preview và production đều trỏ đến Neon qua API Render. Chỉ dùng dữ liệu được phép trên môi trường này.
- Để build thủ công từ máy đã đăng nhập Expo, chạy `npx eas-cli@28.5.0 build --platform android --profile preview`.
- Với GitHub Actions, cấu hình hai repository secret `EXPO_TOKEN` có quyền build dự án và `GOOGLE_SERVICES_JSON` chứa nội dung JSON của ứng dụng Android. Biến dạng file trên EAS không tự cấp dữ liệu cho GitHub runner. Khi workflow có trên nhánh mặc định, chọn **Android APK Build & Release → Run workflow** và chọn đúng nhánh. Preview chỉ lưu APK và SHA-256 dưới dạng artifact.
- Sau khi kiểm thử thiết bị, đồng bộ version trong `package.json` và `app.json`, tăng `android.versionCode` cho phiên bản mới. Tag dạng `vX.Y.Z` khớp phiên bản sẽ chạy profile production và đăng GitHub Release sau khi xác minh chữ ký.

### Monitoring cho Assignment 3

Ứng dụng Android tích hợp Firebase Analytics và Crashlytics, mặc định tắt cho đến khi người dùng đồng ý trong Cài đặt. Xem [hướng dẫn cấu hình và kiểm chứng](docs/FIREBASE_MONITORING.md). EAS preview và production yêu cầu file `GOOGLE_SERVICES_JSON` của Firebase app `com.codeischeap.travelmate`. Web và Expo Go không gửi monitoring.
