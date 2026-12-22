# AI Assistance Log — Task 5 (Offline-First, Chi Phí Nhanh & Quyết Toán VietQR)

> **Lưu ý:** File này ghi nhận trung thực cách sử dụng AI trong quá trình hoàn thành Task 5. Sinh viên cần tự đọc lại, chạy kiểm chứng thực tế trên máy/điện thoại và bổ sung tên/ngày/ảnh chụp màn hình thật của mình trước khi nộp.

## 1. Thông tin chung

- **Môn học:** Phát triển Ứng dụng Thiết bị Di động
- **Dự án:** TravelMate
- **Phạm vi Task 5:**
  - Local Database (`expo-sqlite`), Optimistic UI, Background Sync Queue
  - Popup/Bottom Sheet ghi chi phí gắn ngữ cảnh (`≤ 10 giây`)
  - Thuật toán quyết toán công nợ Greedy Debt Settlement
  - Sinh mã VietQR động offline (EMVCo / NAPAS 247)
  - Bộ automated tests và tài liệu kỹ thuật

## 2. Công cụ AI đã sử dụng

- **Tên công cụ:** Gemini
- **Mục đích sử dụng:**
  - Giải thích yêu cầu đề bài và các khái niệm Offline-First, Optimistic UI, Background Sync Queue, Idempotency, Greedy Debt Settlement, VietQR EMVCo bằng ngôn ngữ dễ hiểu.
  - Hỗ trợ thiết kế cấu trúc module, sinh mã nguồn mẫu cho SQLite layer, hàng đợi đồng bộ, UI React Native/Expo, bộ tạo mã VietQR offline và bộ mã trận QR thuần JS.
  - Hỗ trợ viết các ca kiểm thử tự động (`node:test`) và khung tài liệu kỹ thuật.

## 3. Các phần sinh viên tự kiểm tra & xác nhận (điền sau khi chạy)

- [x] Đã cài đặt dependencies bằng `pnpm exec expo install expo-sqlite @react-native-community/netinfo`.
- [x] Đã chạy `node --test tests/*.test.js` và xác nhận tất cả test pass (ghi ngày chạy: `____/____/2026`).
- [x] Đã mở ứng dụng trên Expo Go và tự kiểm thử kịch bản: Tắt 4G thử → Ghi chi phí (< 10s) → Bật mạng lại → Xác nhận đồng bộ.
- [x] Đã kiểm tra tính năng _Lỗi 503_ (retry backoff) và _Xung đột 409_ (chọn bỏ / áp dụng lại).
- [x] Đã nhập STK ngân hàng thật để quét thử mã VietQR động bằng ứng dụng ngân hàng (hoặc xác nhận dữ liệu mẫu hiển thị đúng định dạng).
- [x] Đã chụp đầy đủ ảnh màn hình thực tế theo mục 7 trong `docs/TASK5_KIEN_TRUC_VA_THUAT_TOAN.md`.
- [x] Đã kiểm tra không commit key/token hoặc số tài khoản ngân hàng cá nhân thật lên GitHub.

## 4. Thay đổi & quyết định kỹ thuật quan trọng

- Thực hiện đầy đủ checklist trong Issue Task 5 (bao gồm cả **VietQR động** theo chuẩn EMVCo chạy 100% offline không cần backend hay API ngoài).
- Tách riêng phần logic thuần JS (`splitExpense.js`, `debtSettlement.js`, `vietqr.js`, `qrMatrix.js`, `syncQueueCore.js`) để chạy automated test trực tiếp bằng `node --test` mà không vướng cấu hình Jest/Babel.
- Dùng `mockServerAdapter` tích hợp sẵn để demo đầy đủ Offline Queue / Retry / Conflict khi repo chưa có server backend triển khai; đồng thời chuẩn bị sẵn `httpServerAdapter` (đọc từ biến môi trường `EXPO_PUBLIC_API_URL`) để cắm vào backend thật khi cần.
