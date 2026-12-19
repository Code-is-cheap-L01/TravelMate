# AI Assistance · Assignment 3

## Task 4 · Live Trip Mode · Issue #21 · 16/12/2026

**Công cụ** — OpenAI Codex, Figma MCP, Expo CLI và Playwright.

**Yêu cầu** — Xây dựng Module 2 độc lập trên Task_4 cho Android, theo checklist Issue #21, thiết kế Figma của nhóm và dữ liệu mẫu theo hợp đồng API.

**Phần AI hỗ trợ** — Đọc tài liệu và thiết kế, tạo màn hình React Native, dữ liệu Stop, logic khoảng cách và chuyển chặng, xử lý quyền, GPS, geofencing, thông báo, lưu SQLite, mở Maps, cấu hình Expo và bộ kiểm thử. Theo yêu cầu tiếp theo, sơ đồ Figma được thay bằng bản đồ Leaflet và OpenStreetMap, ghim theo tọa độ, hiển thị vị trí thiết bị khi có quyền. Đã thêm tuyến ô tô OSRM với bốn điểm mẫu, kiểm tra hình tuyến trên web và thứ tự điểm trong liên kết Google Maps. Đã thêm tổng kết chi phí theo từng điểm và trang chủ độc lập. Không dùng tài khoản hoặc dữ liệu vị trí thật.

**Kiểm tra** — TypeScript, 21 unit test, xuất bundle Android và web, kiểm thử trình duyệt với vị trí mô phỏng. Kịch bản rời vùng phát hiện việc ngắt theo dõi khi GPS lỗi tạm thời. Đã tách lỗi tạm thời khỏi lỗi quyền và chạy lại thành công.

**Cần kiểm chứng thêm** — Chưa cài APK hoặc kiểm thử cảm biến, quyền hệ điều hành, Maps, thông báo và tác vụ nền trên Android. Ảnh minh chứng là bản web. Nhóm cần rà soát trước khi ghép dữ liệu lịch trình và chi phí thật. Xem [tài liệu Module 2](docs/live-trip.md).
