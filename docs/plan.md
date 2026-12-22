# TravelMate — Kế hoạch triển khai MVP (Assignment 3)

## 0. Mục tiêu và nguyên tắc

- **Mục tiêu sản phẩm:** giúp một nhóm tạo và cập nhật lịch trình, theo dõi chặng tiếp theo, ghi chi phí gắn với chuyến đi và xem hướng dẫn quyết toán.
- **Luồng giá trị MVP:** tạo chuyến → mời thành viên → lập lịch trình → theo dõi chặng tiếp theo/mở Maps → ghi khoản chi → xem số dư và hướng dẫn thanh toán.
- **Mobile stack:** React Native với Expo và TypeScript; dùng Expo Go để chạy và kiểm thử trong quá trình phát triển. Dùng SQLite cục bộ thông qua `expo-sqlite`.
- **Backend và dữ liệu:** dùng TypeScript cho backend; PostgreSQL trên Neon là database phía server, SQLite qua `expo-sqlite` là database cục bộ trên thiết bị. Neon chỉ cung cấp PostgreSQL, không thay thế dịch vụ chạy backend.
- **Nền tảng phát hành:** Android; `minSdk` 24 (Android 7.0), `targetSdk` 36; kiểm thử trên Android 13 (API 33) và API 36. APK độc lập được build bằng EAS Build; signing credentials do EAS quản lý, không commit vào repo.
- **Offline-first:** lịch trình và dữ liệu chi phí đã tải phải xem được khi offline; thao tác tạo/sửa được lưu cục bộ và đồng bộ lại có kiểm soát.
- **Nguyên tắc phạm vi:** chỉ đưa tính năng vào MVP khi hỗ trợ trực tiếp luồng giá trị trên. Ghi lại lý do và liên kết tới user need/giả thuyết; không coi giả định sản phẩm là bằng chứng đã được xác nhận.
- **Quyết định kỹ thuật:** TypeScript cho client và backend; React Native + Expo cho mobile; Node.js 24 LTS + Express trên Render cho API; PostgreSQL trên Neon cho server; SQLite qua `expo-sqlite` cho lưu trữ cục bộ. Dùng HTTPS REST/JSON và WSS; tiếp tục dùng pnpm cho dependencies, scripts và Neon CLI.
- **Tài liệu và bảo mật:** cập nhật `README.md` khi thay đổi setup/build/run/test; cập nhật `AI_ASSISTANCE.md` theo yêu cầu học phần. Không commit secrets, signing credentials hoặc thông tin tài khoản thật. API key nhúng trong app không được xem là bí mật.
- **Trạng thái giao diện:** màn hình tải dữ liệu cần thể hiện Loading, Empty, Success và Error phù hợp; lỗi có hướng khôi phục rõ ràng, không để màn hình trắng.
- **Cấu trúc dự án:** ứng dụng React Native + Expo và cấu hình pnpm nằm ở thư mục gốc; module giao diện nằm trong `src/components/`, backend trong `backend/`, tài liệu trong `docs/`, ảnh trong `assets/`, còn trang giới thiệu tại `index.html`.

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
- VietQR, lưu thông tin tài khoản ngân hàng, xác nhận giao dịch và đối soát thanh toán (để giai đoạn sau; MVP chỉ hiển thị số dư và đề xuất chuyển tiền).

Mọi thay đổi phạm vi cần nêu rõ lý do, tác động tới tiến độ và cập nhật kế hoạch này.

## 2. Quyết định cần chốt trước khi triển khai

- [x] Chọn TypeScript cho client và backend; React Native + Expo cho mobile.
- [x] Chọn PostgreSQL trên Neon cho database server; dùng SQLite qua `expo-sqlite` cho dữ liệu cục bộ trên thiết bị.
- [x] Backend dùng Node.js 24 LTS + TypeScript + Express, deploy dạng long-running Web Service trên Render; WebSocket dùng `ws`, REST là nguồn dữ liệu chuẩn. Neon chỉ host PostgreSQL.
- [x] Android: `minSdk` 24 (Android 7.0), `targetSdk` 36 theo [Google Play target API policy](https://developer.android.com/google/play/requirements/target-sdk); kiểm thử Android 13 (API 33) và Android 16 (API 36). Dùng EAS-managed signing credentials.
- [x] Build APK bằng [EAS Build](https://docs.expo.dev/build-reference/apk/) với profile `preview` (internal APK) để QA và profile phát hành APK; đặt `android.buildType` là `apk`. Dùng Expo Go khi thư viện tương thích; nếu cần native module ngoài Expo Go thì dùng EAS development build.
- [x] API dùng HTTPS + REST + JSON `/v1` và WSS cho thông báo cập nhật; guest token opaque dạng Bearer, không có OAuth/social login trong MVP. Lưu token bằng `expo-secure-store`, không lưu trong SQLite.
- [x] Chỉ có vai trò `owner` và `member`: owner quản lý Trip/thành viên/lời mời; thành viên đọc Trip, tạo/sửa lịch trình và tạo chi phí, chỉ sửa/xóa chi phí do mình tạo. Lời mời do owner tạo, dùng một lần, hết hạn sau 24 giờ, có thể thu hồi; server chỉ lưu hash mã mời.
- [x] Xung đột dùng version do server cấp và `If-Match`/`baseVersion`; trả `409 VERSION_CONFLICT`, không tự ghi đè/merge. Client tải bản mới rồi cho người dùng bỏ thay đổi cũ hoặc áp dụng lại thủ công trên version mới.
- [x] Chi phí dùng VND nguyên; MVP chỉ chia đều cho danh sách thành viên đang hoạt động được chọn. Phần dư 1 VND phân bổ theo thứ tự UUID thành viên tăng dần; người trả không bắt buộc nằm trong danh sách chia. Giữ lịch sử khi thành viên rời Trip, không cho thành viên đã rời tham gia khoản chi mới.
- [x] VietQR và thu thập/lưu thông tin tài khoản ngân hàng nằm ngoài MVP; MVP chỉ hiển thị số dư và đề xuất chuyển tiền, không xác nhận giao dịch.
- [x] Mỗi tính năng MVP phải liên kết user story/nhu cầu và tiêu chí nghiệm thu; nhu cầu chưa kiểm chứng được ghi là giả thuyết.

## 3. Lộ trình thực hiện

### Phase 0 — Chốt phạm vi và hợp đồng kỹ thuật

**Kết quả:** quyết định ở mục 2 được ghi lại; có mô hình dữ liệu tối thiểu, API contract trong `docs/api_document.md` và danh sách user stories/flow cho MVP. Chỉ bắt đầu xây dựng client sau khi hợp đồng API và mô hình dữ liệu server được chốt.

**Điều kiện hoàn tất**

- [x] Chốt framework/runtime backend, hosting backend và cách triển khai realtime; lưu quyết định trong tài liệu dự án.
- [x] Có sơ đồ quan hệ tối thiểu, khóa, ràng buộc và quy tắc xóa/cập nhật trong `docs/database_schema.md`; migration PostgreSQL tại `backend/migrations/001_initial_schema.sql`.
- [x] Có định nghĩa quyền đọc/ghi và vòng đời lời mời thành viên trong `docs/api_document.md`.
- [x] Hoàn thiện `docs/api_document.md` cho các luồng MVP, request/response, lỗi và các quyết định backend; thống nhất contract giữa backend và client.
- [x] Có chính sách version/xung đột, retry và chia tiền được mô tả, thống nhất giữa app và backend.

### Phase 1 — Backend và database phía server

**Phụ thuộc:** Phase 0.

- Dựng backend Node.js 24 LTS + TypeScript + Express thành Render Web Service độc lập với app; hỗ trợ WSS bằng `ws` và cấu hình môi trường dev/test riêng. Xác nhận giới hạn/chi phí hosting trước khi dùng cho phát hành công khai.
- Bản thử nghiệm kết nối điện thoại dùng API đọc chuyến mẫu trong môi trường development và seed idempotent trên Neon branch dev/test; endpoint demo phải tắt ở production.
- Provision PostgreSQL trên Neon bằng Neon CLI qua pnpm (không dùng npm/npx):
  - `pnpm dlx neon@latest init -y --org-id org-still-union-88746640 --project-id little-credit-59432672 --branch production --services postgres`
  - `pnpm dlx neon@latest deploy`
  - Nếu CLI yêu cầu đăng nhập qua trình duyệt, hoàn tất đăng nhập ở đó. Nếu đăng nhập timeout/thất bại, chạy `pnpm dlx neon@latest login` rồi thử lại.
- Neon CLI có thể ghi environment variables vào `.env.local` hoặc `.env`; xác nhận các file này được Git ignore và không commit secrets.
- Dùng branch Neon riêng cho dev/test; không chạy migration, seed hoặc integration tests ghi dữ liệu trên branch `production`.
- Dùng `pg` (node-postgres) với connection pool và pooled connection string của Neon cho Node.js Web Service; giữ connection string trong environment variables.
- Quản lý schema PostgreSQL bằng migration có version và theo dõi trạng thái đã áp dụng; schema lõi ban đầu được định nghĩa tại `backend/migrations/001_initial_schema.sql`. Migration chỉ chạy một lần trên mỗi database, còn quy trình deploy phải nhận diện migration đã áp dụng để không chạy lại. Kết nối backend qua environment variables do Neon cung cấp.
- Xây dựng model và API MVP cho Trip, TripMember, lời mời, ItineraryStop, Expense và phần chia chi phí theo API contract.
- Cấp guest access/refresh token opaque; lưu hash token ở server, lưu token trên client bằng `expo-secure-store`. Kiểm tra quyền owner/member ở mọi thao tác đọc/ghi Trip và validation dữ liệu ở server.
- Áp dụng version cho cập nhật và idempotency cho mutation để xử lý xung đột, retry và gửi lặp an toàn.
- Viết unit/integration tests cho migration, nghiệp vụ, validation, quyền truy cập, lỗi và các thao tác gửi lặp/xung đột.
- Cấu hình CI chạy kiểm tra, build và tests backend bằng pnpm; chuẩn bị dữ liệu test không nhạy cảm. Không ghi credentials thật hoặc dùng chung production credentials trong README.

**Điều kiện hoàn tất**

- [x] Database server khởi tạo được từ migration trên Neon branch test; ràng buộc dữ liệu và quan hệ được kiểm thử.
- [ ] Backend test/deployed environment truy cập được mà không phụ thuộc localhost; cấu hình môi trường không chứa secrets trong repo.
- [ ] `pnpm run build` thành công; khởi chạy backend và kiểm thử end-to-end việc đọc/ghi PostgreSQL trên Neon branch dev/test.
- [ ] Các API MVP có request/response/lỗi khớp `docs/api_document.md` và được kiểm thử.
- [ ] Thành viên không thuộc Trip không thể đọc hoặc sửa dữ liệu Trip qua API.
- [ ] Retry/gửi lặp không tạo dữ liệu trùng; cập nhật bằng version cũ trả lỗi xung đột rõ ràng, không ghi đè âm thầm.
- [ ] CI backend chạy thành công; README mô tả chính xác cách cấu hình và chạy backend/database test.
- [ ] Báo cáo bàn giao nêu thay đổi, output thực tế của `pnpm run build`, kết quả kiểm thử end-to-end và mọi lỗi còn tồn tại.

### Phase 2 — Client, lưu trữ cục bộ và đồng bộ ngoại tuyến

**Phụ thuộc:** backend và database server ở Phase 1; API contract và môi trường test sẵn sàng cho client tích hợp.

- Dựng/tích hợp client React Native + Expo bằng TypeScript tại thư mục gốc; xác nhận các thư viện native của MVP hoạt động trong Expo Go. Nếu cần thư viện native không có sẵn trong Expo Go, chuyển sang development build và cập nhật hướng dẫn chạy.
- Cấu hình TypeScript cho Expo và dùng `.ts`/`.tsx` cho mã nguồn client, bao gồm entry point và màn hình mới.
- Dùng `expo-sqlite` để lưu dữ liệu Trip, thành viên, lịch trình, chi phí và phần chia cần thiết vào SQLite cục bộ; database cục bộ không thay thế dữ liệu chuẩn trên server. Dùng `expo-secure-store` riêng cho access/refresh token.
- Mọi thao tác hỗ trợ offline phải được lưu cục bộ trước khi UI báo đã lưu.
- Outbox lưu mutation ID duy nhất, loại thao tác, bản ghi/version liên quan và trạng thái đồng bộ.
- Retry khi có mạng trở lại; thao tác gửi lặp không được tạo bản ghi trùng. Lỗi xung đột/xác thực hiển thị rõ và không bị loại khỏi hàng đợi âm thầm.
- Tích hợp client với backend đã triển khai; realtime chỉ dùng cho cập nhật khi đang online, hàng đợi offline là cơ chế đồng bộ riêng.
- Cấu hình CI cho client chạy lint, tests và build; không đưa secrets vào repo hoặc artifact.

**Điều kiện hoàn tất**

- [ ] Client gọi được backend test/deployed environment; lỗi mạng, xác thực và validation được hiển thị rõ.
- [ ] Chế độ máy bay: mở được dữ liệu đã tải và lưu/sửa lịch trình hoặc chi phí được hỗ trợ offline.
- [ ] Sau khi force-close/mở lại app, thao tác chờ đồng bộ vẫn còn.
- [ ] Bật mạng và retry nhiều lần không tạo dữ liệu trùng; trạng thái đồng bộ kết thúc chính xác.
- [ ] Thao tác cập nhật bằng version cũ nhận lỗi xung đột rõ ràng; dữ liệu không bị ghi đè âm thầm.
- [ ] Có unit/integration tests cho lưu cục bộ, retry, gửi lặp và xung đột.
- [ ] CI chạy thành công cho client; README mô tả chính xác cách cài đặt, chạy và kiểm thử app.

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
- Chỉ hỗ trợ chia đều trong số thành viên đang hoạt động được chọn; phần dư VND phân bổ thêm 1 đồng theo UUID thành viên tăng dần. Tổng phần chia luôn bằng số tiền; người trả không bắt buộc nằm trong danh sách chia.
- Tính số dư ròng theo công thức: **số đã trả − phần chi phí được phân bổ**.
- Dùng thuật toán ghép người nợ và người được nhận để **giảm số giao dịch**; không tuyên bố luôn đạt số giao dịch tối thiểu toàn cục nếu thuật toán được chọn không đảm bảo điều đó.
- VietQR và lưu thông tin tài khoản ngân hàng không thuộc MVP; chỉ hiển thị số dư, danh sách đề xuất chuyển tiền và hướng dẫn tự thanh toán.

**Điều kiện hoàn tất**

- [ ] Validate số tiền dương, đơn vị VND, thành viên hợp lệ và tổng phần chia bằng tổng chi phí.
- [ ] Tổng số dư của Trip bằng 0 sau khi áp dụng quy tắc chia/làm tròn.
- [ ] Unit tests bao gồm chia đều có dư, danh sách người chia, người trả không tham gia khoản chia, thành viên rời Trip và trường hợp không có giao dịch.
- [ ] Với từng kết quả quyết toán, tổng tiền phải trả và phải nhận cân bằng; mọi giao dịch đề xuất làm giảm số dư về 0.
- [ ] UI nêu rõ đề xuất chuyển tiền chỉ là hướng dẫn; ứng dụng không lưu tài khoản hoặc xác nhận thanh toán.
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
- Quét secrets trong repo và workflow; không log token, tọa độ chính xác hoặc nội dung chi tiêu nếu không cần thiết. MVP không thu thập thông tin tài khoản ngân hàng.
- Build release APK, cài trên thiết bị/emulator mục tiêu độc lập với máy phát triển; lưu hướng dẫn cài đặt và phiên bản phát hành trong README.
- Chỉ bật telemetry cần thiết cho kiểm thử; không thu thập dữ liệu nhạy cảm và công bố rõ việc thu thập nếu bật.

**Điều kiện hoàn tất**

- [ ] CI lint và tests đều thành công; quy trình build standalone APK đã được chạy thành công.
- [ ] APK cài đặt và chạy trên Android 13 (API 33) và Android 16 (API 36); xác nhận `minSdk` 24 trên thiết bị/emulator tương ứng nếu có.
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
