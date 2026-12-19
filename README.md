# TravelMate

TravelMate là ứng dụng điều hành du lịch nhóm all-in-one, tự động kết nối lịch trình, điều hướng 1 chạm và tự động ghi nhận chi phí theo vị trí thực địa - giúp chuyến đi liền mạch và quyết toán minh bạch chỉ trong 3 phút

## Problem 

Các nhóm du lịch tự túc hiện nay phải dùng song song các ứng dụng riêng biệt. Quy trình bị xé vụn này khiến tin nhắn lịch trình dễ bị trôi, thành viên phải nhập đi nhập lại tên địa điểm nhiều lần, lãng quên các khoản chi nhỏ phát sinh khi đang di chuyển ngoài thực địa và mất nhiều thời gian đối chiếu, tranh cãi khi quyết toán nợ chéo cuối chuyến

## Target Users

Nhóm bạn trẻ, học sinh, sinh viên hoặc đồng nghiệp trẻ từ 3 đến 8 người có thói quen đi du lịch tự túc, linh hoạt ngắn ngày (2–4 ngày)

## Solutions

TravelMate cung cấp nền tảng điều hành chuyến đi thời gian thực theo chu trình khép kín "All-in-one Contextual Loop". Ứng dụng kết nối liền mạch 3 mô-đun cốt lõi: Lịch trình cộng tác thời gian thực, Màn hình Live Trip Mode dẫn dắt 1-chạm mở trực tiếp Google Maps, và Ghi chi phí ngữ cảnh tự động điền sẵn tên địa điểm/thành viên kèm thuật toán tối ưu công nợ ròng để quyết toán nhanh

## Chạy ứng dụng bằng Expo Go

Ứng dụng React Native + Expo được cấu hình tại thư mục gốc. Các màn hình hiện dùng dữ liệu minh họa, chưa kết nối backend.

1. Cài Node.js, pnpm và ứng dụng Expo Go trên điện thoại.
2. Tại thư mục gốc dự án, chạy `pnpm install`.
3. Chạy `pnpm start`.
4. Quét mã QR hiển thị trong terminal bằng Expo Go. Điện thoại và máy tính cần cùng mạng Wi-Fi.

Trên nhánh `Task_4`, ứng dụng mở thẳng [Live Trip Mode](docs/live-trip.md). Tiến độ và chi phí nháp được lưu trên máy. Dùng bản cài Android riêng để kiểm thử geofencing nền. Chạy `pnpm test` và `pnpm typecheck` với Node.js 22.13+ hoặc 24. Chạy `pnpm test:web` với Chrome để kiểm tra giao diện.

## Cấu trúc dự án

```text
TravelMate/
├── screens/
│   ├── auth/       # Đăng nhập, đăng ký và xác nhận
│   ├── onboarding/
│   ├── home/
│   ├── trip/       # Tổng quan chuyến đi, lịch trình và Live Trip
│   ├── expense/    # Ghi chi phí, chia hóa đơn và quyết toán
│   ├── profile/
│   ├── settings/
│   └── shared/     # Màn hình/thành phần dùng chung
├── assets/       # Ảnh giao diện và mockup Figma
├── docs/         # Tài liệu sản phẩm và kế hoạch triển khai
├── App.js        # Điểm vào ứng dụng, đọc màn hình từ screens/
├── app.json      # Cấu hình Expo
├── package.json
├── pnpm-lock.yaml
├── index.html    # Trang giới thiệu dự án
└── README.md
```

Mỗi chức năng được tổ chức trong thư mục riêng dưới `screens/`; các màn hình hoặc thành phần dùng chung đặt trong `screens/shared/`. Không cần tạo `README.md` riêng cho từng chức năng; tài liệu dự án tập trung tại `README.md` ở thư mục gốc.
