# TravelMate Android 1.0.0 • Kiểm thử ngày 25/12/2026

[EAS preview f5bb4a90](https://expo.dev/accounts/thinkj07/projects/travelmate/builds/f5bb4a90-f256-4c95-a5d9-91554078417a) được tạo từ thư mục làm việc trên integration, có thay đổi chưa commit. APK có versionCode 1, kích thước 92.552.308 byte, package com.codeischeap.travelmate. apksigner xác nhận chữ ký hợp lệ và cùng chứng thư với bản preview cũ.

SHA-256 của APK là `98B85D57E77C666A62C33C3EC619694072147D55D595D5D9652E658AB0B35048`.

## Kết quả trên AVD TravelMate_API37

| Thao tác | Quan sát |
|---|---|
| Cài mới và mở ứng dụng | Thành công. Không thấy crash hay ANR của TravelMate trong lịch sử thoát của Android |
| Tạo khách QAAndroid | Lần đầu quá thời gian chờ. Thử lại thành công |
| Tạo chuyến QAAndroid25 và buộc dừng ứng dụng | Mở lại vẫn giữ phiên và chuyến |
| Tìm Danang và Hanoi | Cả hai lần đều báo không lấy được vị trí. Truy vấn riêng với tên khách okhttp/4.12.0 trả 403, khai báo TravelMate trả 200. Cần xác minh HTTP trong ứng dụng trước khi kết luận nguyên nhân |
| Ghim thủ công và mở hành trình | WebView tải bản đồ, lưu điểm, chuyển sang trạng thái Đang đi. Điểm đầu hiển thị số 0 dù lịch bắt đầu từ 1. Ghim thử không đại diện cho tọa độ thật của Hà Nội |
| Quyền vị trí và GPS | Hộp thoại quyền không hoàn tất qua ADB. Đã thử cấp quyền trực tiếp trên máy ảo rồi thu hồi. Không xác nhận được vị trí, theo dõi nền hoặc độ chính xác |
| Mất mạng | Tắt Wi-Fi và dữ liệu di động, ghi Taxi 50.000 đồng. Sau khi buộc dừng và mở lại vẫn có đúng một khoản chờ gửi |
| Có mạng trở lại | Số thay đổi chờ gửi về 0. Đăng nhập lại vẫn có đúng một khoản 50.000 đồng |
| Nâng cấp Guest | Giữ chuyến, chặng đang đi và khoản chi sau đăng xuất và đăng nhập bằng email |
| Thông báo | Cấp quyền thành công. Chưa kiểm tra nhận đúng giờ |
| Giao diện | Đã xem trang chủ ở chiều rộng khoảng 393 dp và 320 dp. Đã thử nút Back khi điều hướng |
| Firebase | Ban đầu tắt. Sau khi bật, Analytics ghi monitoring_probe và tải lên HTTP 204. Crashlytics ghi lỗi không nghiêm trọng và đưa báo cáo vào DataTransport khi mở lại. Chưa xác minh trên Console. Đã tắt chia sẻ và DebugView sau thử nghiệm |

Tài khoản thử, chuyến đi và khoản chi còn trên dịch vụ production. Đã đăng xuất. Chưa kiểm thử trên điện thoại thật hoặc xác nhận đăng ký email trực tiếp trên APK. Kiểm thử tự động riêng đạt 53 đơn vị, 12 API, 17 máy chủ, 3 giám sát, các bài kiểm tra kiểu, web E2E và bản đồ.
