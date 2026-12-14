# TravelMate

TravelMate là ứng dụng điều hành du lịch nhóm all-in-one, tự động kết nối lịch trình, điều hướng 1 chạm và tự động ghi nhận chi phí theo vị trí thực địa - giúp chuyến đi liền mạch và quyết toán minh bạch chỉ trong 3 phút

## Problem 

Các nhóm du lịch tự túc hiện nay phải dùng song song các ứng dụng riêng biệt. Quy trình bị xé vụn này khiến tin nhắn lịch trình dễ bị trôi, thành viên phải nhập đi nhập lại tên địa điểm nhiều lần, lãng quên các khoản chi nhỏ phát sinh khi đang di chuyển ngoài thực địa và mất nhiều thời gian đối chiếu, tranh cãi khi quyết toán nợ chéo cuối chuyến

## Target Users

Nhóm bạn trẻ, học sinh, sinh viên hoặc đồng nghiệp trẻ từ 3 đến 8 người có thói quen đi du lịch tự túc, linh hoạt ngắn ngày (2–4 ngày)

## Solutions

TravelMate cung cấp nền tảng điều hành chuyến đi thời gian thực theo chu trình khép kín "All-in-one Contextual Loop". Ứng dụng kết nối liền mạch 3 mô-đun cốt lõi: Lịch trình cộng tác thời gian thực, Màn hình Live Trip Mode dẫn dắt 1-chạm mở trực tiếp Google Maps, và Ghi chi phí ngữ cảnh tự động điền sẵn tên địa điểm/thành viên kèm thuật toán tối ưu công nợ ròng để quyết toán nhanh

## Chạy giao diện mẫu bằng Expo Go

Mã nguồn và cấu hình React Native + Expo nằm trong `mobile/`. Giao diện hiện tại là một màn hình với dữ liệu minh họa, chưa kết nối backend.

1. Cài Node.js, pnpm và ứng dụng Expo Go trên điện thoại.
2. Tại thư mục gốc dự án, chạy `pnpm --dir mobile install`.
3. Chạy `pnpm --dir mobile start`.
4. Quét mã QR hiển thị trong terminal bằng Expo Go. Điện thoại và máy tính cần cùng mạng Wi-Fi.

Nút **Đã đến** để thử tương tác trong ứng dụng; **Mở bản đồ** mở điểm đến mẫu trong Google Maps.

## Cấu trúc dự án

```text
TravelMate/
├── mobile/       # Ứng dụng React Native + Expo và pnpm-lock.yaml
├── assets/       # Ảnh giao diện dùng cho trang giới thiệu
├── docs/         # Tài liệu sản phẩm và kế hoạch triển khai
├── index.html    # Trang giới thiệu dự án
└── README.md
```
