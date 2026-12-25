# Đối chiếu TravelMate ngày 25/12/2026

| Yêu cầu | Bằng chứng thực có | Nơi trình bày | Phần còn thiếu |
|---|---|---|---|
| Tổ chức và tiến độ | Trang tổ chức, hướng dẫn, bảng công việc và các mục 19–22 xem được | Trang liên kết, 4.1–4.4 | FUT-14. Xác nhận trạng thái cuối, công khai đúng bản tích hợp và nhật ký AI |
| Phạm vi MVP | Đề xuất BTL 1, dịch vụ và thiết bị | 1, 6.8 | FUT-15. Kết luận lại sau kiểm thử hai máy |
| Dịch vụ | Phản hồi /v1/health 200, kiểm thử dịch vụ, phiên khách và chuyến lưu ở máy chủ | 2, 5 | FUT-09. Xác nhận thao tác đồng thời, lỗi kết nối và phục hồi trên Android |
| Tài khoản và hành trình | Ảnh máy ảo hai đợt, phép thử tính tiền trong meal.txt | 2.8, 3, 5.8 | FUT-01–04. Đăng ký, đổi thiết bị, nâng cấp, mời và quyết toán trên cùng bản |
| Thiết kế | Ảnh Home từ assets/screenshots/design, ảnh trang chủ khách afc88a2a | 3.10 | FUT-08, 14. Bổ sung các màn hình còn thiếu và kiểm tra ngoài nhóm. Truy vấn tự động Figma trả 403, Behance trả 429, chưa kết luận về quyền xem |
| Trách nhiệm và AI | Liên kết từng phần và nhật ký AI của ứng dụng lẫn dịch vụ trong cùng dự án | 4.4, 4.8 | FUT-13. Chưa thấy tham chiếu AI_ASSISTANCE trong src và backend/src. Xác nhận mức, người phụ trách, đóng góp và kiểm chứng cá nhân. L3 có rủi ro nếu phần lớn sản phẩm do AI tạo. Cần sinh viên tự kiểm tra, phát triển và ghi nhận đóng góp thực tế |
| Kiểm thử | tests.txt, meal.txt, hai biên bản ANDROID_QA và ảnh trong pictures/app | 5, phụ lục | FUT-09–10. Hoàn tất E2E01–08 và TC11–12 trên Android 13, hai máy và thực địa |
| APK và phân phối | Tải không đăng nhập, SHA-256 khớp afc88a2a, máy ảo API 37 cài cập nhật | Trang liên kết, 5.12–13, phụ lục | FUT-07, 14–15. Lưu bản tải lâu dài trước 08/01/2027. Ghi ngày gửi, kênh, phiên bản, phản hồi, cài mới API 33 |
| Trang giới thiệu và poster | Trang công khai truy cập được, chưa thấy APK | Trang liên kết | FUT-14. Cập nhật ảnh bản chạy, tải APK, cài đặt, phản hồi và bổ sung poster PDF A0 |
| Đánh giá ngoài nhóm | Kịch bản và quy tắc tính | 6.1–4, 6.7 | FUT-11–12. Tối thiểu năm người, biên bản ẩn danh, cải tiến và thử lại |
| Giám sát | Firebase CLI, các tệp JSON đã bỏ định danh, trips.sql và trips.csv | 6.5–6 | FUT-05–06. Ảnh Console có bộ lọc, báo cáo Analytics, dữ liệu sau phân phối. Phiên hiện có thiếu quyền analytics.readonly |
| Nghiệm thu | Kết quả hồi quy và các giới hạn | 5.13, 6.10–11 | FUT-15. Theo dõi từng vấn đề, kiểm tra lại dịch vụ, hạn nộp và quy ước tên nhóm theo thông báo lớp |

Ảnh tiền tố old- thuộc f5bb4a90. Ảnh ứng dụng còn lại thuộc afc88a2a. Thiết kế Home lấy từ thư mục ảnh thiết kế thực có. Ảnh tổng hợp giám sát không được dùng thay ảnh Console. Bộ 12 ca API ở biên bản cũ và lần chạy lại 14 ca trong tests.txt là hai thời điểm khác nhau.

Gói ZIP dùng nội bộ. Chạy pdflatex main.tex, bibtex main rồi pdflatex main.tex hai lượt từ gốc gói. Chỉ nộp PDF sau khi hoàn tất các mục còn thiếu.
