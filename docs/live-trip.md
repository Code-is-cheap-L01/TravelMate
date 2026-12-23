# Live Trip Mode · Assignment 3 · Issue #21

Với tài khoản khách, mở chuyến đã đồng bộ và thêm điểm dừng. **Mở hành trình trực tiếp** sử dụng đúng chuyến đang chọn. Điểm có tọa độ hiện trên bản đồ, điểm chưa có giờ vẫn mở được và không tạo nhắc lịch. Tổng kết bao gồm chi phí từng điểm dừng và các khoản chung. Tiến độ và chi phí dùng chung hàng đợi đồng bộ của tài khoản.

[Hộp thoại định vị](https://www.figma.com/design/CZABZnP40F3PHmhCYVFLZY/Figma-Design-TravelMate?node-id=41-8124), [bản đồ](https://www.figma.com/design/CZABZnP40F3PHmhCYVFLZY/Figma-Design-TravelMate?node-id=41-6971) và [lịch trình](https://www.figma.com/design/CZABZnP40F3PHmhCYVFLZY/Figma-Design-TravelMate?node-id=41-6698) là các frame tham chiếu. Màn hình bổ sung thẻ kế tiếp, tiến độ và thao tác Live Trip. Thanh điều hướng toàn ứng dụng thuộc phần tích hợp chung.

## Chạy thử trên Android

1. Dùng Node.js 24 và pnpm. Chạy `pnpm install --frozen-lockfile` rồi `pnpm start`. Mở bằng Expo Go tương thích SDK 58 để thử giao diện và GPS tiền cảnh.
2. Để thử geofencing nền, dùng Android SDK, JDK và điện thoại đã bật USB debugging. Kiểm tra `adb devices` rồi chạy `pnpm exec expo run:android --device`. Lệnh này tạo dự án Android cục bộ. Với EAS đã được nhóm cấu hình, có thể dùng `eas build -p android --profile preview` để tạo APK. Mã gói độc lập là `com.travelmate.live`.
3. Vào **Tổng quan** để bật **Nhắc lịch** và **Theo dõi khi chạy nền** riêng biệt. Cấp quyền vị trí chính xác trước khi chọn “Luôn cho phép” trong cài đặt Android. Tắt theo dõi nền để gỡ vùng đã đăng ký.
4. Vào **Lịch trình** hoặc chạm số trên bản đồ để chọn chặng thủ công.

## Luồng dữ liệu

Mở **Chuyến đi → Mở hành trình trực tiếp** sau khi tạo chuyến và thêm điểm dừng. Live Trip lấy lịch theo ngày từ chuyến đang chọn. Khi mất mạng, thay đổi trạng thái và chi phí được ghi vào hàng đợi SQLite. Trang chủ và sổ chi phí cùng đọc các thay đổi này. Khi hoàn thành hoặc bỏ qua tất cả điểm, màn hình tổng kết cho phép ghi thêm chi phí tại điểm đã đến.

## Bản đồ đường phố

Khi thay đổi tuyến, ứng dụng gửi các tọa độ điểm dừng hợp lệ theo thứ tự tới [máy chủ demo OSRM](https://github.com/Project-OSRM/osrm-backend/wiki/Demo-server), bỏ qua điểm đã bỏ qua và không gửi GPS thiết bị cho OSRM. Kết quả được lưu trong bộ nhớ trong phiên. Khi không có tuyến, ứng dụng giữ ghim và liên kết Google Maps. Cần chọn dịch vụ định tuyến phù hợp trước khi phát hành rộng rãi.

Khi Metro khởi động, `metro.config.js` đóng gói `src/features/live-trip/map/map.html` cùng JavaScript và CSS từ Leaflet vào `src/features/live-trip/map/map.generated.json`. Sau khi sửa HTML, dừng Metro rồi chạy `pnpm start --clear`. Chạy `node tests/live-trip/map-bridge.mjs` sau khi Metro tạo tệp để thử trao đổi dữ liệu với WebView giả lập và kiểm tra khi mất mạng.

`src/features/live-trip/device/localNotifications.ts` chỉ nạp các hàm thông báo cục bộ của Expo SDK 58. Khi nâng SDK, kiểm tra lại các đường dẫn nội bộ trong tệp này.

Kéo và dùng hai ngón để thu phóng, chạm vào một số để xem chi tiết điểm dừng. **Vị trí tôi** xuất hiện sau khi có GPS. **Toàn tuyến** đưa khung nhìn về các điểm dừng, kể cả khi thiết bị đang ở xa chuyến đi. Bản đồ vẫn dùng được khi từ chối quyền.

Cần kết nối mạng để tải nền bản đồ. Nếu mất mạng, bấm **Thử lại** khi có kết nối. Các ô bản đồ được tải từ tile.openstreetmap.org theo vùng đang xem, có thể cho biết khu vực của bạn khi chọn **Vị trí tôi**. Không tải hàng loạt hoặc lưu trước bản đồ ngoại tuyến. Xem [chính sách sử dụng](https://operations.osmfoundation.org/policies/tiles/).

## Vị trí và vòng đời

| Trạng thái | Cách xử lý |
|---|---|
| Chưa cấp quyền | Hộp thoại giải thích xuất hiện một lần. Chỉ xin quyền khi người dùng chọn bật định vị. |
| Từ chối, chặn vĩnh viễn, tắt GPS | Giữ thao tác thủ công. Khi người dùng thử lại, xin quyền nếu được phép hoặc chuyển đến cài đặt ứng dụng hay dịch vụ vị trí. |
| Tiền cảnh | Theo dõi một điểm, vào vùng ở khoảng cách ≤100 m và rời ở ≥150 m. Hai ngưỡng hạn chế dao động. Bỏ qua mẫu thiếu độ chính xác hoặc sai số trên 50 m khi xét vùng. |
| Chuyển ứng dụng | Hủy bộ theo dõi tiền cảnh, kể cả khi đăng ký bất đồng bộ hoàn thành muộn. Khi bật theo dõi nền, Expo Task Manager xử lý vùng Android bán kính 120 m. Lưu trạng thái vùng, bỏ sự kiện trùng và lần rời khi chưa vào. |
| Trở lại ứng dụng | Đọc lại quyền, dịch vụ vị trí, vùng và chặng. Tiếp tục theo dõi nếu đủ quyền. Không lưu lịch sử tọa độ thiết bị. |
| Thông báo | Lên lịch cục bộ trước giờ dự kiến 10 phút cho các chặng còn hiệu lực. Chỉ hủy thông báo có tiền tố live-. Thông báo vùng khi chạy nền cần bật cả hai công tắc. Android có thể trì hoãn sự kiện hoặc ngừng chạy sau khi buộc dừng. |

## Kiểm thử

- `pnpm test` chạy các bài kiểm thử cho khoảng cách, ngưỡng vùng, quyền, chuyển chặng, Maps và lịch nhắc. `pnpm typecheck` kiểm tra TypeScript.
- `pnpm test:web` cần Chrome. Playwright chạy bản export cục bộ, ghi chi phí ngoại tuyến, đồng bộ với thành viên khác, chuyển chặng và mô phỏng GPS vào/ra. `pnpm exec expo export --platform android --platform web` kiểm tra bundle.
- Cần xác minh trên Android thật hoặc giả lập. Thử từ chối hai lần, bật lại quyền từ cài đặt, tắt GPS, đổi ứng dụng, kiểm tra Maps và khởi động lại. Với điểm đầu, dùng tọa độ 11.9416, 108.4383 rồi 11.9450, 108.4383. Lặp lại khi đưa ứng dụng xuống nền. Xác minh chỉ báo một lần, kiểm tra lịch nhắc trước giờ và hủy nhắc khi bỏ qua điểm. Chụp lại bằng chức năng chụp màn hình Android. Chưa kiểm thử các bước native này.

## Ảnh tham khảo từ bản mẫu web 375 × 812

Ảnh từ giao diện đang chạy trong Chrome, dùng GPS giả lập. Chưa có ảnh từ Android.

| Quyền vị trí | Chặng hiện tại và kế tiếp | Lịch trình |
|---|---|---|
| ![Quyền](../assets/screenshots/live-trip/permission.png) | ![Bản đồ](../assets/screenshots/live-trip/map.png) | ![Lịch trình](../assets/screenshots/live-trip/timeline.png) |

| Vào vùng | Rời vùng | Ghi chi phí |
|---|---|---|
| ![Đến](../assets/screenshots/live-trip/arrival.png) | ![Rời](../assets/screenshots/live-trip/exit.png) | ![Chi phí](../assets/screenshots/live-trip/expense.png) |
