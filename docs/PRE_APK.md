# TravelMate • Kiểm tra trước khi tạo APK

Đợt kiểm tra ngày 24/12/2026 trên nhánh `integration`, nền `7c1f5ea` kèm thay đổi local. Chưa tạo APK mới.

## Kết quả đã xác minh

| Phạm vi | Kết quả |
|---|---|
| TypeScript | Frontend, models và backend đều đạt |
| Kiểm thử tự động | 53 unit, 12 API, 17 backend và 3 monitoring đều đạt |
| Chrome | Web E2E và map bridge đạt. Đã kiểm tra nhãn tab và nút ghi chi phí ở chiều rộng 320, 375, 412 px |
| Giao diện | [60 ảnh web](../assets/screenshots/step-9/README.md), gồm 6 ảnh cập nhật và 4 ảnh mới cho luồng tài khoản |
| Render và Neon | Lần đầu health trả 502, lần sau HTTP 200 và database connected. Kiểm tra cấu hình bằng `node scripts/check-android.mjs --ci` đạt |
| Firebase | Expo nạp cấu hình Android. Analytics có stream. EAS có biến file SECRET cho preview và production. Chưa đối chiếu nội dung file trên EAS |
| GitHub | Không có lượt chạy Actions cho commit nền. Workflow integration-ci mới chỉ có local. Repository và tổ chức chưa cấp EXPO_TOKEN và GOOGLE_SERVICES_JSON cho Actions |

## Kiểm thử trực tiếp trên production

Đã tạo hai tài khoản thử dùng miền example.org, trong đó một tài khoản nâng cấp từ Guest, và một chuyến đi tên **QA TravelMate upgrade**. Giữ lại dữ liệu thử trên Neon. Không ghi mật khẩu hay token vào tài liệu.

- Đăng ký thành công, email trùng dù khác chữ hoa trả 409, mật khẩu sai trả 401, đăng nhập đúng trả cùng danh tính.
- Sau đăng xuất, access token và refresh token của phiên đó đều bị từ chối với 401. Phiên đăng nhập thứ hai vẫn hoạt động.
- Nâng cấp bằng email trùng trả 409 và giữ trạng thái khách. Email mới giữ nguyên ID và chuyến đi qua lần đăng nhập kế tiếp. Phiên khách cũ bị từ chối khi đăng xuất lại.
- Tài khoản khác không thấy chuyến đi trong snapshot và không đọc được chi tiết theo ID.

## Android

Đã khởi động và tắt AVD TravelMate_API37 trên máy Windows này. ADB xác nhận API 37, màn hình 1080 × 2340, Google Play Services và WebView. Mở lại bằng PowerShell khi cần.

```powershell
& "$env:ANDROID_HOME\emulator\emulator.exe" -avd TravelMate_API37
```

Sau khi có bản cài được phép, kiểm tra lại đăng nhập, khôi phục phiên sau khi đóng ứng dụng, Back, quyền GPS, theo dõi nền, thông báo, WebView, tìm địa điểm, mất mạng và đồng bộ lại. Đối chiếu trên điện thoại thật và Android 13. Xem [quy trình xác minh Firebase](FIREBASE_MONITORING.md) để kiểm tra hai sự kiện và việc tắt chia sẻ.

## Điều kiện còn thiếu

- Cần kiểm chứng SDK native trên bản mới. APK cũ không đại diện cho mã hiện tại.
- Nếu dùng workflow APK của GitHub, cần cấp hai secret nêu trên. CI nhánh integration không cần hai secret này.
- Kiểm tra quyền truy cập liên kết và các mục còn đánh dấu thiếu trong báo cáo. Số liệu của bản minh họa cũ không dùng để kết luận về bản Android mới.
