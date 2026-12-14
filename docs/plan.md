# TravelMate — Kế hoạch triển khai MVP (Assignment 3)

## 0. Mục tiêu và nguyên tắc

- **Mục tiêu sản phẩm:** giúp một nhóm tạo và cập nhật lịch trình, theo dõi chặng tiếp theo, ghi chi phí gắn với chuyến đi và xem hướng dẫn quyết toán.
- **Luồng giá trị MVP:** tạo chuyến → mời thành viên → lập lịch trình → theo dõi chặng tiếp theo/mở Maps → ghi khoản chi → xem số dư và hướng dẫn thanh toán.
- **Mobile stack:** React Native với Expo; dùng Expo Go để chạy và kiểm thử trong quá trình phát triển. Dùng SQLite cục bộ thông qua `expo-sqlite`.
- **Nền tảng phát hành:** Android; cung cấp APK cài đặt độc lập và kiểm thử trên Android 13 (API 33). Expo Go không phải APK phát hành; cần build standalone APK riêng bằng EAS Build hoặc quy trình build phù hợp. Trước khi phát triển, ghi rõ `minSdk`, `targetSdk` và thiết bị/phiên bản Android tối thiểu cần hỗ trợ.
- **Offline-first:** lịch trình và dữ liệu chi phí đã tải phải xem được khi offline; thao tác tạo/sửa được lưu cục bộ và đồng bộ lại có kiểm soát.
- **Nguyên tắc phạm vi:** chỉ đưa tính năng vào MVP khi hỗ trợ trực tiếp luồng giá trị trên. Ghi lại lý do và liên kết tới user need/giả thuyết; không coi giả định sản phẩm là bằng chứng đã được xác nhận.
- **Quyết định kỹ thuật:** mobile stack và local database đã chốt: React Native + Expo, `expo-sqlite` (SQLite). Trước khi triển khai, chốt backend, giao thức API, realtime, hosting và cách build APK. Ghi quyết định trong tài liệu dự án; không để nhiều lựa chọn thay thế chưa quyết định trong task thực thi.
- **Tài liệu và bảo mật:** cập nhật `README.md` khi thay đổi setup/build/run/test; cập nhật `AI_ASSISTANCE.md` theo yêu cầu học phần. Không commit secrets, signing credentials hoặc thông tin tài khoản thật. API key nhúng trong app không được xem là bí mật.
- **Trạng thái giao diện:** màn hình tải dữ liệu cần thể hiện Loading, Empty, Success và Error phù hợp; lỗi có hướng khôi phục rõ ràng, không để màn hình trắng.
- **Cấu trúc dự án:** ứng dụng React Native + Expo và cấu hình pnpm nằm ở thư mục gốc; màn hình ứng dụng nằm trong `screens/`, tài liệu trong `docs/`, ảnh trong `assets/`, còn trang giới thiệu tại `index.html`.

## 1. Phạm vi MVP

### Bao gồm

1. Tạo chuyến, tham gia bằng lời mời/mã và quản lý thành viên tối thiểu.
2. Tạo/sửa/xóa điểm dừng theo ngày, sắp xếp lại lịch trình và xem cập nhật của thành viên khác.
3. Xem chặng kế tiếp, xác nhận chặng thủ công và mở ứng dụng bản đồ với tọa độ điểm đến.
4. Ghi chi phí gắn với chuyến/điểm dừng; chọn người trả và người chia; xem số dư và danh sách chuyển tiền đề xuất.
5. Đọc dữ liệu đã tải và lưu thao tác lịch trình/chi phí khi offline; đồng bộ khi có mạng, có trạng thái đồng bộ để người dùng nhận biết.
6. Backend được triển khai độc lập với máy phát triển, CI chạy kiểm thử và tạo APK.

### Không chặn MVP (để sau hoặc chỉ làm nếu còn thời gian)

- Geofencing, theo dõi vị trí nền, tự động mở popup chi phí và push notification.
- Guest web/PWA, đăng nhập mạng xã hội và các luồng onboarding nâng cao.
- Theo dõi analytics chi tiết, tối ưu hóa thời tiết/lộ trình, GenAI và landing page nâng cao.
- Xác nhận giao dịch ngân hàng hoặc đối soát thanh toán. VietQR trong MVP chỉ tạo thông tin chuyển khoản/QR; không khẳng định tiền đã được chuyển.

Mọi thay đổi phạm vi cần nêu rõ lý do, tác động tới tiến độ và cập nhật kế hoạch này.

## 2. Quyết định cần chốt trước khi triển khai

- [x] Chọn mobile stack: React Native + Expo; dùng Expo Go trong phát triển và `expo-sqlite` cho SQLite cục bộ.
- [ ] Chọn backend, database phía server, hosting và cách triển khai realtime.
- [ ] Chốt `minSdk`, `targetSdk`, quy trình ký APK và thiết bị kiểm thử.
- [ ] Chọn quy trình build standalone APK; xác nhận các thư viện native cần dùng tương thích Expo Go hoặc có kế hoạch dùng development build khi cần.
- [ ] Chốt hợp đồng API, quyền truy cập theo thành viên chuyến đi và cách cấp/thu hồi lời mời.
- [ ] Chốt chính sách xung đột offline: mỗi bản ghi có version phía server; cập nhật dựa trên version cũ bị từ chối có lỗi xung đột, không âm thầm ghi đè. Client hiển thị lựa chọn tải bản mới hoặc áp dụng lại thay đổi.
- [ ] Chốt quy tắc chia tiền: đơn vị VND nguyên, cách chia đều phần dư, trường hợp tùy chỉnh người tham gia và cách xử lý thành viên rời chuyến.
- [ ] Chốt cách tạo VietQR và nguồn thông tin tài khoản do người dùng cung cấp; QR chỉ là hướng dẫn thanh toán, không phải xác nhận giao dịch.
- [ ] Liên kết mỗi tính năng MVP với user need, user story hoặc giả thuyết cần kiểm chứng; ghi các tính năng bị loại khỏi MVP.

## 3. Lộ trình thực hiện

### Phase 0 — Chốt phạm vi và hợp đồng kỹ thuật

**Kết quả:** quyết định ở mục 2 được ghi lại; có mô hình dữ liệu tối thiểu, API contract trong `docs/api_document.md` và danh sách user stories/flow cho MVP.

**Điều kiện hoàn tất**

- [ ] Có sơ đồ quan hệ tối thiểu: Trip, TripMember, ItineraryStop, Expense và phần chia của từng thành viên.
- [ ] Có định nghĩa quyền đọc/ghi và vòng đời lời mời thành viên.
- [ ] Hoàn thiện `docs/api_document.md` cho các luồng MVP, ví dụ request/response/lỗi và các quyết định backend còn mở.
- [ ] Có chính sách version/xung đột, retry và chia tiền được mô tả, thống nhất giữa app và backend.

### Phase 1 — Nền tảng backend, client và CI

**Phụ thuộc:** Phase 0.

- Dựng client React Native + Expo ở thư mục gốc và backend; dùng pnpm từ thư mục gốc, chạy app trên Android qua Expo Go và cấu hình môi trường triển khai độc lập.
- Cài đặt CI chạy lint, unit tests và build; không đưa secrets vào repo hoặc artifact.
- Xác nhận các thư viện native của MVP hoạt động trong Expo Go. Nếu cần thư viện native không có sẵn trong Expo Go, chuyển sang development build và cập nhật hướng dẫn chạy.
- Xây dựng auth/guest token tối thiểu nếu cần cho luồng đã chốt; áp dụng kiểm tra quyền ở backend cho mọi Trip.
- Cấp tài khoản/dữ liệu test không nhạy cảm trong môi trường test. Không ghi credentials thật hoặc dùng chung production credentials trong README.

**Điều kiện hoàn tất**

- [ ] CI chạy thành công trên thay đổi app và backend.
- [ ] Backend test/deployed environment truy cập được mà không phụ thuộc localhost.
- [ ] Thành viên không thuộc Trip không thể đọc hoặc sửa dữ liệu Trip qua API.
- [ ] README mô tả chính xác cách cấu hình và chạy môi trường test.

### Phase 2 — Lưu trữ cục bộ và đồng bộ ngoại tuyến

**Phụ thuộc:** API contract của Phase 0; có thể triển khai song song với backend sau khi contract ổn định.

- Dùng `expo-sqlite` để lưu dữ liệu Trip, thành viên, lịch trình, chi phí và phần chia cần thiết vào SQLite cục bộ.
- Mọi thao tác hỗ trợ offline phải được lưu cục bộ trước khi UI báo đã lưu.
- Outbox lưu mutation ID duy nhất, loại thao tác, bản ghi/version liên quan và trạng thái đồng bộ.
- Retry khi có mạng trở lại; thao tác gửi lặp không được tạo bản ghi trùng. Lỗi xung đột/xác thực hiển thị rõ và không bị loại khỏi hàng đợi âm thầm.
- Realtime chỉ dùng cho cập nhật khi đang online; hàng đợi offline là cơ chế đồng bộ riêng.

**Điều kiện hoàn tất**

- [ ] Chế độ máy bay: mở được dữ liệu đã tải và lưu/sửa lịch trình hoặc chi phí được hỗ trợ offline.
- [ ] Sau khi force-close/mở lại app, thao tác chờ đồng bộ vẫn còn.
- [ ] Bật mạng và retry nhiều lần không tạo dữ liệu trùng; trạng thái đồng bộ kết thúc chính xác.
- [ ] Thao tác cập nhật bằng version cũ nhận lỗi xung đột rõ ràng; dữ liệu không bị ghi đè âm thầm.
- [ ] Có unit/integration tests cho lưu cục bộ, retry, gửi lặp và xung đột.

### Phase 3 — Lịch trình cộng tác

**Phụ thuộc:** Phase 1 và các luồng đọc/ghi cơ bản của Phase 2.

- Tạo chuyến, tham gia theo cơ chế mời đã chốt, thêm/sửa/xóa điểm dừng theo ngày.
- Sắp xếp điểm dừng; các thành viên cùng Trip nhận cập nhật khi online.
- Hiển thị dữ liệu đã lưu khi offline và trạng thái thay đổi chưa đồng bộ.
- Chỉ hiển thị khoảng cách/thời gian di chuyển nếu nguồn dữ liệu và giới hạn dịch vụ đã được xác định; không chặn luồng lịch trình nếu dịch vụ ngoài không khả dụng.

**Điều kiện hoàn tất**

- [ ] Hai thiết bị là thành viên cùng Trip thấy thay đổi lịch trình online trong thời gian mục tiêu do nhóm thống nhất.
- [ ] Người không có quyền thành viên không thể sửa Trip.
- [ ] Tạo, sửa, xóa và sắp xếp điểm dừng có validation và trạng thái Loading/Empty/Success/Error phù hợp.
- [ ] Có tests cho validation và cập nhật lịch trình; có kiểm thử tích hợp trên hai client.

### Phase 4 — Chi phí và quyết toán

**Phụ thuộc:** Phase 1 và model thành viên/Trip; offline mutation dùng Phase 2.

- Ghi chi phí bằng VND, gắn với Trip và tùy chọn điểm dừng; lưu người trả cùng phần chi phí được phân bổ cho từng thành viên.
- Mặc định chia đều trong số người được chọn; quy tắc phân bổ phần dư VND phải xác định ổn định và tổng phần chia phải bằng đúng số tiền.
- Tính số dư ròng theo công thức: **số đã trả − phần chi phí được phân bổ**.
- Dùng thuật toán ghép người nợ và người được nhận để **giảm số giao dịch**; không tuyên bố luôn đạt số giao dịch tối thiểu toàn cục nếu thuật toán được chọn không đảm bảo điều đó.
- Nếu tạo VietQR, cho người dùng xác nhận thông tin tài khoản/nội dung trước khi tạo. Ứng dụng không xác nhận giao dịch nếu không có tích hợp đối soát được phê duyệt.

**Điều kiện hoàn tất**

- [ ] Validate số tiền dương, đơn vị VND, thành viên hợp lệ và tổng phần chia bằng tổng chi phí.
- [ ] Tổng số dư của Trip bằng 0 sau khi áp dụng quy tắc chia/làm tròn.
- [ ] Unit tests bao gồm chia đều có dư, tùy chỉnh danh sách người chia, nhiều người trả, người không tham gia khoản chi và không có giao dịch.
- [ ] Với từng kết quả quyết toán, tổng tiền phải trả và phải nhận cân bằng; mọi giao dịch đề xuất làm giảm số dư về 0.
- [ ] QR hiển thị đúng người nhận, số tiền và nội dung đã xác nhận; UI nêu rõ đây không phải xác nhận thanh toán.
- [ ] Có test offline/retry cho tạo chi phí và đảm bảo không tạo khoản chi trùng.

### Phase 5 — Live Trip tối giản

**Phụ thuộc:** Phase 3. GPS/geofence không phải điều kiện hoàn tất MVP.

- Hiển thị điểm hiện tại/kế tiếp, thời gian dự kiến từ lịch trình và trạng thái chặng.
- Cho phép check-in/check-out thủ công.
- Nút mở Maps với tọa độ đã chọn; xử lý trường hợp không có ứng dụng Maps phù hợp bằng URL fallback.
- Không tự bật popup hoặc yêu cầu thao tác khi phát hiện vị trí; không khuyến khích dùng app khi đang lái xe.

**Điều kiện hoàn tất**

- [ ] Kiểm thử deep link/URL với tọa độ chính xác và fallback khi ứng dụng bản đồ không khả dụng.
- [ ] Live Trip dùng được khi từ chối quyền vị trí vì MVP không phụ thuộc GPS.
- [ ] Trạng thái chặng được khôi phục sau khi đóng và mở lại app.

### Phase 6 — Tích hợp, QA và phát hành

**Phụ thuộc:** Các luồng MVP của Phase 2–5.

- Rà soát trạng thái Loading/Empty/Success/Error trên các màn hình lấy dữ liệu.
- Chạy unit/integration/UI tests, kiểm thử offline, lỗi mạng, xung đột, quyền truy cập và chuyển trạng thái app.
- Quét secrets trong repo và workflow; không log token, thông tin tài khoản ngân hàng, tọa độ chính xác hoặc nội dung chi tiêu nếu không cần thiết.
- Build release APK, cài trên thiết bị/emulator mục tiêu độc lập với máy phát triển; lưu hướng dẫn cài đặt và phiên bản phát hành trong README.
- Chỉ bật telemetry cần thiết cho kiểm thử; không thu thập dữ liệu nhạy cảm và công bố rõ việc thu thập nếu bật.

**Điều kiện hoàn tất**

- [ ] CI lint và tests đều thành công; quy trình build standalone APK đã được chạy thành công.
- [ ] APK cài đặt và chạy trên Android 13 (API 33) và các phiên bản tối thiểu đã công bố.
- [ ] Kiểm thử end-to-end được luồng tạo chuyến → lịch trình → Live Trip/Maps → ghi chi phí → xem quyết toán.
- [ ] Kiểm thử offline, retry, conflict, quyền truy cập, dữ liệu rỗng/lỗi và khôi phục sau khi app bị đóng.
- [ ] README có setup/build/run/test, cách cài APK và tài khoản/dữ liệu test an toàn; `AI_ASSISTANCE.md` được cập nhật theo yêu cầu học phần.

## 4. Đo lường usability

- Đo thời gian ghi chi phí thống nhất từ **lúc form hiển thị đến khi lưu thành công**, không dùng thời gian “trong vòng 15 phút sau khi rời quán” thay cho thời gian thao tác.
- Trong pilot, ghi số người/nhóm, bối cảnh, tác vụ, thời gian hoàn thành, lỗi và trường hợp bỏ dở; báo cáo giới hạn của mẫu nhỏ, không khái quát quá mức.
- Nhóm thống nhất ngưỡng mục tiêu trước khi test. Báo cáo median và p90; dùng kết quả để điều chỉnh UX, không coi một con số đơn lẻ là bằng chứng xác nhận toàn bộ sản phẩm.
- Không thu thập dữ liệu vị trí, thông tin tài khoản hoặc dữ liệu chi tiêu thật cho analytics nếu không có nhu cầu, thông báo và biện pháp bảo vệ phù hợp.

## 5. Danh sách phát hành

- [ ] Automated tests cho backend/API, offline queue, conflict policy, chia tiền và luồng app chính.
- [ ] Kiểm thử thủ công: dữ liệu đầu vào sai, mất mạng, gửi lặp, xung đột, từ chối quyền, đóng/mở app và màn hình nhỏ.
- [ ] Rà soát traceability: user need/giả thuyết → requirement/user story → MVP feature → task → test.
- [ ] Kiểm tra secrets và quyền truy cập; xác nhận không dùng credentials production trong môi trường test.
- [ ] Build, cài và chạy thử release APK trên thiết bị/emulator mục tiêu.
- [ ] Cập nhật `docs/plan.md` khi phạm vi, phụ thuộc hoặc tiêu chí hoàn tất thay đổi; cập nhật `README.md` khi hướng dẫn dự án thay đổi.
