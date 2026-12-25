# Firebase monitoring cho Assignment 3

## Trạng thái và phạm vi

Đã thêm React Native Firebase 27.2.0 cho Analytics và Crashlytics trên Android. `app.config.js` gắn native plugins khi có cấu hình Firebase đúng package. Preview và production yêu cầu cấu hình này. Web, Expo Go và các test Node không gửi monitoring. Cần build lại APK vì các SDK có native module, cập nhật JavaScript qua OTA là chưa đủ.

Đã đăng ký Android app `com.codeischeap.travelmate` trong project `travelmate-ad09d` và xác nhận Google Analytics có luồng dữ liệu cho app này. Expo đã nạp được plugin từ cấu hình thật trên máy. File `google-services.json` được Git bỏ qua. Chưa xác minh sự kiện Analytics hoặc báo cáo Crashlytics từ thiết bị. Nhóm vẫn cần chạy thử với người dùng và phân tích kết quả để hoàn thành Assignment 3.

## Kiểm tra Firebase trên máy, chưa tạo APK

Trong PowerShell tại thư mục gốc, đăng nhập bằng tài khoản Google của nhóm rồi liệt kê project.

```powershell
pnpm dlx firebase-tools login
pnpm dlx firebase-tools projects:list
pnpm dlx firebase-tools apps:list ANDROID --project YOUR_PROJECT_ID
```

Thay `YOUR_PROJECT_ID` bằng Firebase Project ID của nhóm. ID dự án Expo không dùng được ở đây. Dùng `--project` để chọn đích cho từng lệnh. Không cần chạy `firebase init` vì dự án đã có `firebase.json` cho React Native Firebase.

Sau khi tải file Android từ Firebase Console vào thư mục gốc, chạy kiểm tra cấu hình mà không in nội dung JSON.

```powershell
git check-ignore google-services.json
node -e "process.env.REQUIRE_FIREBASE_MONITORING='1'; require('./app.config.js')({config:require('./app.json').expo}); console.log('Firebase Android config OK')"
pnpm test:monitoring
```

Kiểm tra này xác nhận cấu trúc file và package. Cần đối chiếu project trên Console và kiểm chứng sự kiện trên Android riêng.

## Kết nối Firebase và EAS

1. Trong Firebase Console, chọn project của nhóm hoặc tạo project TravelMate và bật Google Analytics. Chọn tài khoản Analytics và thiết lập dữ liệu phù hợp với nhóm.
2. Đăng ký Android app có package `com.codeischeap.travelmate`. Tải file `google-services.json`. Đây là cấu hình client, tuyệt đối không dùng service-account JSON hoặc private key thay thế.
3. Đặt file tại gốc repo để build từ máy này, hoặc đặt biến `GOOGLE_SERVICES_JSON` thành đường dẫn file. File ở gốc đã được Git bỏ qua.
4. Với GitHub Actions, thêm repository secret `GOOGLE_SERVICES_JSON` có giá trị là toàn bộ nội dung JSON. Workflow kiểm tra package rồi tạo file tại gốc, EAS upload cùng source theo `.easignore` hiện tại. Cấu hình secret `EXPO_TOKEN` để build EAS. Với build từ máy cá nhân, file tại gốc là đủ. Có thể dùng EAS File variable `GOOGLE_SERVICES_JSON` cho preview/production thay thế, nhưng cần bảo đảm file cũng có sẵn khi CLI resolve config ở máy khởi chạy. File visibility Secret chỉ đọc được trên EAS server, nên vẫn cần bản local cho bước resolve này.
5. Bật Crashlytics trong Firebase Console. Giữ nguyên backend Render/Neon. Không cần chuyển dữ liệu nghiệp vụ sang Firebase.
6. Chạy kiểm tra và build APK.

```powershell
pnpm typecheck
pnpm test:monitoring
pnpm test:api
pnpm exec expo config --type public
npx eas-cli@28.5.0 build --platform android --profile preview
```

Preview và production có `REQUIRE_FIREBASE_MONITORING=1`, vì vậy build sẽ báo lỗi rõ ràng nếu thiếu file. Phát triển web hoặc Expo Go vẫn chạy khi chưa có file. Biến này yêu cầu cấu hình SDK, việc thu thập vẫn do người dùng tự chọn trong ứng dụng.

## Lựa chọn của người dùng và dữ liệu

Vào Hồ sơ → Cài đặt → Chia sẻ số liệu sử dụng và lỗi để đồng ý hoặc tắt. Tùy chọn mặc định tắt, lưu bằng Secure Store trên thiết bị. Tắt sẽ ngừng gửi sự kiện nghiệp vụ, tắt collection, reset dữ liệu Analytics trên máy và xóa báo cáo Crashlytics chưa gửi. Tắt không xóa dữ liệu đã gửi trước đó trên Firebase. Lựa chọn áp dụng cho thiết bị, không gắn với tài khoản guest.

Chỉ gửi thuộc tính theo allowlist. Không đặt user ID từ tài khoản TravelMate. Không gửi tên, số tiền, nội dung khoản chi, tọa độ, mã mời, token, thông tin ngân hàng hoặc raw request/response. Firebase vẫn có thể sử dụng app-instance/install identifiers và metadata kỹ thuật theo SDK khi người dùng bật thu thập. Advertising ID, SSAID, quảng cáo cá nhân hóa và tự động báo màn hình được tắt.

Crash native được Crashlytics thu thập khi được bật. Các lỗi xử lý được của JavaScript chỉ gửi mã cố định như `API_SERVER_ERROR`, `SYNC_FAILED`, `EXPENSE_SAVE_FAILED`, cùng stack tại điểm báo. Tạo báo lỗi JS tự động bị tắt để tránh gửi message chứa dữ liệu nghiệp vụ. Lỗi API 4xx và mất mạng dự kiến không được coi là crash. SDK lỗi sẽ không ngắt nghiệp vụ.

## Sự kiện và định nghĩa số liệu

| Sự kiện | Thuộc tính | Ý nghĩa |
|---|---|---|
| `expense_form_opened` | Không | Form có thành viên và đã khởi tạo |
| `expense_saved` | `duration_ms`, `within_10_seconds` | Lưu trên thiết bị thành công, thời gian từ khởi tạo form đến khi lưu hoàn tất |
| `expense_save_failed` | Không | Không lưu được khoản chi |
| `live_trip_opened` | Không | Mount màn hình Live Trip |
| `stop_changed` | `status` | Lưu trạng thái chặng thành công |
| `maps_opened` | Không | Hệ điều hành chấp nhận mở liên kết bản đồ |
| `gps_permission` | `status` | Kết quả khi người dùng bấm bật GPS |
| `api_request_completed` | `operation`, `method`, `status`, `duration_ms`, `success` | Một lần gọi HTTP, endpoint đã thay ID bằng `id`, không có query |
| `sync_completed` | `total`, `applied`, `duplicate`, `conflict`, `rejected` | Batch có thao tác, đã nhận xác nhận và lưu snapshot/outbox bền vững |
| `sync_failed` | `error_type` | Một lần đồng bộ thất bại, gồm cả lần tải snapshot |
| `monitoring_probe` | Không | Kiểm tra kết nối, phải loại khỏi dữ liệu đánh giá người dùng |

`within_10_seconds` và `success` là 0 hoặc 1. Chi phí lưu offline được tính là lưu thành công trên thiết bị, không đồng nghĩa đã lên server. Khi form đã mở nhưng thiếu thành viên, timer chỉ bắt đầu lúc form được khởi tạo. Thời gian gồm khoảng chờ người dùng và lưu dữ liệu, không phải chỉ thời gian CPU. Event Live Trip đếm lượt mở, không đại diện số người duy nhất.

Trong Google Analytics, đăng ký custom metrics cho `duration_ms`, `within_10_seconds`, `success`, `total`, `applied`, `duplicate`, `conflict`, `rejected`. Dùng custom dimensions cho `operation`, `error_type`, `status`, `method` khi cần. Chọn phạm vi và đơn vị theo thuộc tính, giữ tên nhất quán.

| Chỉ số đề xuất | Cách tính và giới hạn |
|---|---|
| Thời gian ghi chi | Trung bình từ duration, median/P90 từ bản xuất event-level nếu có. Không suy ra median/P90 từ giá trị trung bình trên dashboard |
| Tỷ lệ ghi chi trong 10 giây | Tổng `within_10_seconds` của expense_saved / số expense_saved |
| Tỷ lệ API thành công | Tổng `success` / số api_request_completed. Có tính refresh/retry, request polling và 401, cần phân tích theo operation |
| Tỷ lệ thao tác có xác nhận thành công | Tổng applied + duplicate / tổng total. Đếm theo lượt gửi batch, có thể đếm lại khi retry |
| Lần sync lỗi | Đếm sync_failed theo error_type. Không cộng số lần thử này vào mẫu số thao tác vì khác đơn vị |
| Độ ổn định | Crash-free users/sessions và các lỗi nonfatal trong Crashlytics, phân theo version |

Luồng mở form → lưu chỉ dùng làm tỷ lệ thô theo event count. Muốn phân tích funnel theo phiên dùng GA Explore, nêu rõ có thể mở nhiều form và chưa có correlation ID riêng. Chưa đo thời gian một thay đổi offline duy nhất hội tụ trên hai thiết bị. Không tuyên bố các metric vượt quá mức đo hiện có.

## Kiểm chứng trên Android

1. Cài APK có Firebase config. Vào Cài đặt và bật chia sẻ. Trước khi bật không được thấy event nghiệp vụ phát sinh từ bản cài mới.
2. Bật DebugView trên thiết bị kiểm thử.

```powershell
adb shell setprop debug.firebase.analytics.app com.codeischeap.travelmate
```

3. Bấm **Gửi sự kiện kiểm tra monitoring**. Tìm `monitoring_probe` trên Analytics DebugView. Mã lỗi nonfatal `MONITORING_PROBE` xuất hiện trên Crashlytics sau khi upload, có thể cần khởi động lại app và chờ xử lý. Nút này không cố tình làm ứng dụng crash.
4. Tạo chuyến có thành viên, mở form ghi chi, lưu một lần. Xác minh đúng một event mở và lưu, duration hợp lý, không có dữ liệu nhạy cảm. Mở Live Trip, hoàn thành chặng, mở Maps, yêu cầu GPS và kiểm tra event tương ứng.
5. Tắt mạng, ghi chi, bật mạng, đợi sync. So sánh batch total và các kết quả với dữ liệu đã đồng bộ. Lỗi mạng dự kiến là event kỹ thuật, không phải native crash.
6. Tắt chia sẻ, thực hiện lại các bước và đóng/mở app. Xác minh không có event nghiệp vụ mới. SDK có thể đã gửi các event trước thời điểm tắt, phân biệt bằng thời gian.
7. Trên bản QA riêng, kiểm tra native fatal crash theo hướng dẫn Crashlytics chính thức rồi khởi động lại. Chưa có nút gây crash trong bản dành cho người dùng. Ghi nhận phiên bản, commit, thiết bị, thời gian, kết quả và ảnh minh chứng. Không ghi crash-free đạt 100% khi chưa thu được dữ liệu.
8. Tắt DebugView trước khi phát cho người dùng thật. Event debug bị loại khỏi Analytics tổng hợp, nên không dùng DebugView làm bộ số liệu chính cho báo cáo.

```powershell
adb shell setprop debug.firebase.analytics.app .none.
```

## Bằng chứng cho Assignment 3

Tạo thư mục bằng chứng riêng theo đợt thử nghiệm, ghi phiên bản/commit APK, thời gian thu thập, số người tham gia ngoài nhóm, việc đồng ý thu thập và thiết bị. Lưu ảnh Analytics/Crashlytics, bản xuất số liệu, bảng kết quả tác vụ và vấn đề trên Issue Tracker. Phân tích ít nhất một khía cạnh tương tác và một khía cạnh độ tin cậy, nêu giới hạn mẫu nhỏ và các lần retry. Loại monitoring_probe và dữ liệu nội bộ khỏi phân tích người dùng.

Chọn một vấn đề có bằng chứng, sửa, kiểm thử lại với cùng tác vụ và so sánh trước/sau. Không có kết quả thực nghiệm nào được điền sẵn trong tài liệu này. Người tham gia cần trực tiếp dùng APK, đồng ý ghi hình nếu có, và được ẩn danh trong báo cáo.

## Kiểm tra tự động và nguồn tham khảo

Các kiểm tra đã đạt trên nhánh integration gồm 53 unit test, 12 API test, 3 monitoring test, typecheck và model typecheck. Android JavaScript export và web E2E đã chạy thành công. Các kiểm tra này không thay thế việc build native APK và xác nhận SDK gửi dữ liệu vào Firebase project thực tế.

- [Expo và Firebase](https://docs.expo.dev/guides/using-firebase/)
- [React Native Firebase setup](https://rnfirebase.io/)
- [Analytics](https://rnfirebase.io/analytics/usage)
- [Crashlytics](https://rnfirebase.io/crashlytics/usage)
- [Firebase DebugView](https://firebase.google.com/docs/analytics/debugview)
- [EAS environment variables](https://docs.expo.dev/eas/environment-variables/usage/)
