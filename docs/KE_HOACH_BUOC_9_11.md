# TravelMate • Kế hoạch từ bước 9 đến bước 11

Mốc bắt đầu là commit `f74f704` trên nhánh `integration-task-3`. Bước 8 đã tích hợp dữ liệu theo tài khoản, lịch trình, Live Trip và chi phí. Hai phiên Chrome đã chạy được luồng cộng tác. Các chức năng phụ thuộc thiết bị vẫn cần kiểm tra trên Android.

## Bước 9 — Chuẩn hóa giao diện và trải nghiệm

- [x] **9.1. Rà soát giao diện.** Chụp các màn hình hiện tại, đối chiếu với thiết kế trong `assets/screenshots/design/`. Ghi lại các chỗ lệch bố cục, chữ bị cắt, nút khó bấm và thao tác trùng lặp.
- [x] **9.2. Chuẩn hóa thành phần dùng chung.** Cập nhật màu, phông chữ, khoảng cách và bo góc trong `src/shared/theme.ts`. Thống nhất nút, thẻ, ô nhập, tiêu đề và thông báo lỗi trong `src/shared/Primitives.tsx`.
- [x] **9.3. Rà soát điều hướng.** Kiểm tra bốn tab, nút quay lại, vùng an toàn, bàn phím và cửa sổ nhập liệu. Giữ đúng chuyến đang chọn khi đổi tab hoặc quay về từ Live Trip.
- [x] **9.4. Chỉnh từng luồng.** Làm lần lượt từ giới thiệu và khảo sát đến Trang chủ, Chuyến đi, Live Trip, Chi phí, Quyết toán, Hồ sơ và Cài đặt. Dùng chung cách hiển thị ngày giờ, số tiền và trạng thái đồng bộ.
- [x] **9.5. Xử lý các trạng thái đặc biệt.** Phân biệt đang tải, chưa có chuyến, mất mạng, lỗi tải và xung đột. Hiển thị cách thử lại khi lỗi và giữ dữ liệu đã lưu khi mất mạng.
- [x] **9.6. Kiểm tra kích thước.** Thử chiều rộng 320, 375 và 412 px với tên dài, số tiền lớn và cỡ chữ tăng. Lưu ảnh đối chiếu trong `assets/screenshots/` bằng dữ liệu thử.

**Điều kiện hoàn thành** là các thao tác chính đều nhìn thấy và bấm được, không còn màn hình tải vô hạn và các luồng trong `pnpm test:web` vẫn chạy thành công.

### Kết quả bước 9 trên web

- [Thư viện 56 ảnh](../assets/screenshots/step-9/README.md) gồm các màn hình, hộp thoại và trạng thái lỗi. Mở `assets/screenshots/step-9/index.html` trong trình duyệt để xem theo nhóm.
- Đã kiểm tra Chrome với hai phiên khách ở chiều rộng 320, 375 và 412 px. Các tình huống gồm tạo phiên sau lỗi kết nối, mời thành viên, sửa lịch trình, ghi chi ngoại tuyến, xử lý xung đột, quyết toán, GPS giả lập, đổi sở thích và đăng xuất.
- Đã sửa lỗi nhãn tab bị cắt ở 320 px, bỏ thao tác tạo chuyến trùng lặp, phân biệt tải lần đầu với danh sách trống và hiển thị lỗi nhập số tiền. Kiểm tra bổ sung trên Trang chủ với tên dài, chữ phóng lớn bằng CSS và số tiền trên một tỷ đồng.
- Chạy `pnpm screenshots` để chụp lại. Biến môi trường `TM_WIDTH` thay đổi chiều rộng kiểm thử, `TM_CAPTURE_DIR` thay đổi thư mục ảnh. Mặc định dùng 375 px. Dùng API thử nghiệm cục bộ và dữ liệu giả.
- Đăng nhập hiện dùng phiên khách. Xác minh các quyền hệ điều hành, bàn phím thật, nhắc lịch, định vị nền và lưu thông tin nhận tiền trên Android thuộc bước 10.

## Bước 10 — Kiểm thử trên Android và sửa lỗi tích hợp

Dùng hai tài khoản thử trên hai thiết bị hoặc một điện thoại và một phiên Chrome độc lập. Dùng bản Android cài riêng để kiểm tra định vị nền. Ghi lại thiết bị, phiên bản Android, commit, các bước tái hiện và kết quả thực tế cho từng lỗi.

| Hoàn tất | Tình huống | Kết quả cần đạt |
| --- | --- | --- |
| [ ] | Tạo phiên khách, chọn sở thích, đóng hẳn rồi mở lại | Khôi phục đúng tài khoản, sở thích và chuyến đang chọn |
| [ ] | Tạo chuyến nhiều ngày, mời thành viên bằng mã hoặc QR, sửa và kéo thả điểm dừng | Hai phiên thấy cùng thứ tự, ngày và quyền thao tác |
| [ ] | Bật chế độ máy bay, hoàn thành chặng, ghi chi, mở lại ứng dụng rồi bật mạng | Hàng đợi còn sau khi mở lại, đồng bộ đúng một lần và tổng chi khớp giữa các màn hình |
| [ ] | Sửa cùng một khoản chi từ hai phiên có phiên bản dữ liệu khác nhau | Hiện xung đột, cho phép chọn cách xử lý và hai phiên hội tụ về cùng giá trị |
| [ ] | Từ chối rồi cấp lại quyền GPS, vào và rời vùng khi ứng dụng ở tiền cảnh và chạy nền | Có thao tác thủ công khi thiếu quyền, không báo trùng khi qua vùng |
| [ ] | Bật nhắc lịch, đổi giờ, bỏ qua điểm rồi chuyển chuyến | Nhắc trước 10 phút với điểm hợp lệ và hủy nhắc cũ |
| [ ] | Thêm, sửa, xóa khoản chi và kiểm tra số dư từng người | Tổng số dư bằng 0, chỉ người tạo được sửa hoặc xóa, VietQR chỉ hiện sau khi đối chiếu thành công |
| [ ] | Lưu tài khoản nhận tiền thử, mở lại, đăng xuất rồi tạo phiên mới | Thông tin ngân hàng và dữ liệu chuyến cũ không xuất hiện ở phiên mới |

Kiểm tra nội dung VietQR bằng dữ liệu thử, không thực hiện giao dịch. Chạy lại các lệnh dưới đây sau khi sửa lỗi.

```sh
pnpm typecheck
pnpm typecheck:models
pnpm test
pnpm test:api
pnpm backend:test
pnpm test:web
pnpm test:map
```

**Điều kiện hoàn thành** là các bài kiểm thử tự động đều đạt, có kết quả kiểm thử Android và đã xử lý các lỗi gây mất dữ liệu, sai công nợ, sai quyền hoặc chặn luồng chính. Ghi rõ các trường hợp chưa thể xác minh.

## Bước 11 — Đóng gói APK và bàn giao

- [ ] **11.1. Kiểm tra cấu hình.** Đối chiếu mã ứng dụng, phiên bản, quyền Android và địa chỉ API trong profile `preview` của `eas.json`. Kiểm tra backend đích hoạt động và không đưa bí mật vào biến `EXPO_PUBLIC_*`.
- [ ] **11.2. Tạo APK thử nghiệm.** Từ commit đã kiểm thử, chạy `eas build --platform android --profile preview`. Ghi lại mã commit, mã bản build và đường dẫn tải APK.
- [ ] **11.3. Kiểm tra bản cài.** Cài APK trên máy sạch, mở khi không chạy Metro và thử lại luồng tạo phiên, tham gia chuyến, Live Trip, ghi chi ngoại tuyến, kết nối lại và quyết toán.
- [ ] **11.4. Hoàn thiện tài liệu.** Cập nhật README, hướng dẫn cài APK, ảnh màn hình, kết quả kiểm thử và giới hạn còn lại. Chuẩn bị kịch bản trình diễn với hai tài khoản thử.
- [ ] **11.5. Bàn giao.** Gửi nhóm đường dẫn bản cài và tài liệu sau khi được duyệt. Việc hợp nhất vào `main` thực hiện riêng sau khi nhóm rà soát.

**Điều kiện hoàn thành** là người nhận cài được APK, kết nối được backend và tự chạy được kịch bản trình diễn theo tài liệu.
