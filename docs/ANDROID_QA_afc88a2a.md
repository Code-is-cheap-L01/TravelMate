# TravelMate 1.0.0 • Kiểm thử hồi quy ngày 25/12/2026
EAS preview afc88a2a-f5a7-4805-8697-aee19fcab104. Cài cập nhật từ f5bb4a90 trên TravelMate_API37, Android Emulator. Cùng chứng thư ký và package com.codeischeap.travelmate.
SHA-256 C11B8D03DAFA80C4F6B8DD6D136F2D1345E4809FB3EAF6735C87B68E2298F415

1. Guest đạt. Đặt độ trễ mạng 20000 ms, bấm tạo một lần, chờ hơn 15 giây rồi trả mạng về bình thường. Ứng dụng tự vào trang chủ. Ảnh guest, slow, retry, guestResult. Hai kiểm thử API riêng xác nhận giới hạn thử lại và tái sử dụng mã thao tác. Không đo số yêu cầu thực tế tại máy chủ.
2. Tìm kiếm đạt. Hanoi và Danang mỗi truy vấn trả 5 kết quả. Chọn Đà Nẵng hiển thị ghim. Ảnh hanoi, danang, selected.
3. GPS đạt trong ứng dụng ở tiền cảnh. Chờ hơn 15 giây trước khi bấm cấp quyền chính xác khi dùng ứng dụng. Ghim chuyển tới Cầu Rồng. Thay đổi tọa độ mô phỏng làm khoảng cách thay đổi từ 925 m xuống 463 m. Ảnh permWait, gps, live, timeline.
4. Số thứ tự đạt. Điểm đầu hiển thị 1 trên lịch, bản đồ, thẻ điểm tiếp theo và danh sách Live Trip. Ảnh itinerary, live, timeline.

Đã đăng xuất và tắt máy ảo. Phiên khách thử QAFixes và chuyến QARegression được tạo trên dịch vụ production. Không xóa dữ liệu máy chủ. Không kiểm tra các chức năng khác hoặc điện thoại thật trong đợt này.
