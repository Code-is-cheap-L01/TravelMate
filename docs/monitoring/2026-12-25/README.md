# TravelMate • Hồ sơ giám sát ứng dụng

Mở [báo cáo PDF](TravelMate-Monitoring.pdf) hoặc [bản HTML](index.html). Hai ảnh có tên kết thúc bằng summary.png là biểu đồ tổng hợp từ dữ liệu xuất. Hai ảnh probe.png và live.png là ảnh máy ảo. Chưa có ảnh chụp giao diện Firebase Console.

Đối chiếu kết quả trên máy ảo với [biên bản Android ban đầu](../../../reports/evidence/ANDROID_QA_f5bb4a90.md) và [biên bản kiểm thử hồi quy](../../../reports/evidence/ANDROID_QA_afc88a2a.md).

## Kiểm tra nguồn
- [Crashlytics](https://console.firebase.google.com/project/travelmate-ad09d/crashlytics) • Xem ứng dụng Android, khoảng 24–25/12/2026. Chọn Non-fatal và tìm MONITORING_PROBE. Đối chiếu [lỗi đã ghi nhận](../../../reports/evidence/topIssues.json). Chọn Fatal để đọc tỷ lệ phiên không gặp sự cố. Các báo cáo [tổng hợp](../../../reports/evidence/appSummary.json), [FATAL](../../../reports/evidence/FATAL.json), [ANR](../../../reports/evidence/ANR.json) và [NON_FATAL](../../../reports/evidence/NON_FATAL.json) được xuất bằng Firebase CLI và đã bỏ định danh.
- [Google Analytics](https://analytics.google.com/analytics/web/#/p571526477/reports/intelligenthome) • Chọn Báo cáo và mở Sự kiện. Chụp số người dùng, khoảng ngày và số lần phát sinh các sự kiện expense_form_opened, expense_saved, live_trip_opened, sync_completed nếu có. Không tính các sự kiện kiểm tra vào tương tác thực tế. Phiên CLI hiện tại thiếu quyền analytics.readonly.
- [Truy vấn](../../../reports/evidence/trips.sql) và [kết quả](../../../reports/evidence/trips.csv) • Truy vấn chỉ đọc và kết quả tổng hợp. Không có tên hoặc email người dùng trong kết quả. Số liệu phản ánh các bản ghi còn tồn tại khi truy vấn. Dữ liệu có thể thay đổi sau khi người dùng chỉnh sửa.
- Khoảng đo kết thúc 08:48:29 ngày 25/12/2026 giờ Việt Nam. Nếu dashboard dùng ngày trọn vẹn, ghi lại giờ chụp và múi giờ để giải thích chênh lệch.

## Bổ sung trước khi nộp
Cần ảnh hai dashboard có ngày, bộ lọc, tiêu đề và số liệu. Che thông tin tài khoản và mã thiết bị. Ghi riêng số người thử ngoài nhóm và số người đồng ý bật chia sẻ. Không gộp các chuyến trên Neon với người dùng Firebase.
