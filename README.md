# TravelMate

TravelMate là ứng dụng điều hành du lịch nhóm all-in-one, tự động kết nối lịch trình, điều hướng 1 chạm và tự động ghi nhận chi phí theo vị trí thực địa - giúp chuyến đi liền mạch và quyết toán minh bạch chỉ trong 3 phút

## Problem 

Các nhóm du lịch tự túc hiện nay phải dùng song song các ứng dụng riêng biệt. Quy trình bị xé vụn này khiến tin nhắn lịch trình dễ bị trôi, thành viên phải nhập đi nhập lại tên địa điểm nhiều lần, lãng quên các khoản chi nhỏ phát sinh khi đang di chuyển ngoài thực địa và mất nhiều thời gian đối chiếu, tranh cãi khi quyết toán nợ chéo cuối chuyến

## Target Users

Nhóm bạn trẻ, học sinh, sinh viên hoặc đồng nghiệp trẻ từ 3 đến 8 người có thói quen đi du lịch tự túc, linh hoạt ngắn ngày (2–4 ngày)

## Solutions

TravelMate cung cấp nền tảng điều hành chuyến đi thời gian thực theo chu trình khép kín "All-in-one Contextual Loop". Ứng dụng kết nối liền mạch 3 mô-đun cốt lõi: Lịch trình cộng tác thời gian thực, Màn hình Live Trip Mode dẫn dắt 1-chạm mở trực tiếp Google Maps, và Ghi chi phí ngữ cảnh tự động điền sẵn tên địa điểm/thành viên kèm thuật toán tối ưu công nợ ròng để quyết toán nhanh

## Chạy ứng dụng bằng Expo Go

Ứng dụng React Native + Expo được cấu hình tại thư mục gốc. Trang chủ tải chuyến đi minh họa từ backend; các màn hình khác hiện là UI mẫu.

1. Cài Node.js, pnpm và ứng dụng Expo Go trên điện thoại.
2. Tại thư mục gốc dự án, chạy `pnpm install`.
3. Chạy `pnpm start`.
4. Quét mã QR hiển thị trong terminal bằng Expo Go. Điện thoại và máy tính cần cùng mạng Wi-Fi.

## Chạy backend và kiểm thử trên điện thoại

Backend hiện cung cấp endpoint chỉ đọc cho chuyến đi minh họa; dữ liệu được seed vào PostgreSQL trên Neon branch dev/test và app lấy dữ liệu qua API. Endpoint demo tự tắt khi `NODE_ENV=production`.

1. Cài dependencies tại thư mục gốc bằng `pnpm install`.
2. Tạo `.env` từ `.env.example` nếu chưa có; nếu `.env` đã tồn tại, giữ nguyên và bổ sung các biến còn thiếu. Đặt `DATABASE_URL` trỏ đến Neon branch dev/test, không dùng production.
3. Tạo schema và dữ liệu mẫu bằng `pnpm backend:migrate` rồi `pnpm backend:seed`.
4. Mở terminal thứ nhất, chạy `pnpm start:backend`. API lắng nghe trên cổng `3001` và mạng LAN; kiểm tra `http://localhost:3001/health`.
5. Mở terminal thứ hai, chạy `pnpm start` và quét QR bằng Expo Go trên điện thoại. Điện thoại và máy tính phải cùng mạng Wi-Fi; nếu tự nhận diện địa chỉ API không hoạt động, đặt `EXPO_PUBLIC_API_URL=http://<IPv4-máy-tính>:3001` trong `.env` rồi khởi động lại Expo.

Trang chủ hiển thị trạng thái tải/lỗi và có nút thử kết nối lại. Các màn onboarding, khảo sát, hồ sơ, cài đặt và xác thực hiện là giao diện mẫu; backend xác thực và thao tác ghi chưa được triển khai.

## Cấu trúc dự án

```text
TravelMate/
├── src/
│   ├── components/
│   │   ├── home/
│   │   ├── auth/       # Đăng nhập, đăng ký và xác nhận
│   │   ├── logout/
│   │   ├── onboarding/
│   │   ├── profile/
│   │   ├── settings/
│   │   ├── shared/     # Thành phần dùng chung
│   │   └── surveys/
│   ├── constants/      # Màu sắc và cấu hình dùng chung
│   ├── hooks/          # Hook tải dữ liệu demo
│   └── services/       # Kết nối API
├── assets/       # Ảnh giao diện và mockup Figma
├── docs/         # Tài liệu sản phẩm và kế hoạch triển khai
├── App.js        # Entry Expo, chuyển tới src/App.tsx
├── backend/      # API Express, migration và dữ liệu mẫu
├── app.json      # Cấu hình Expo
├── package.json
├── pnpm-lock.yaml
├── index.html    # Trang giới thiệu dự án
└── README.md
```

Các module được tổ chức trong thư mục riêng dưới `src/components/`; các thành phần dùng chung đặt trong `src/components/shared/`. Hằng số dùng chung và hook dùng chung được đặt lần lượt trong `src/constants/` và `src/hooks/`. Không cần tạo `README.md` riêng cho từng chức năng; tài liệu dự án tập trung tại `README.md` ở thư mục gốc.
