# TravelMate · Kiểm toán UI/UX và tiến độ

Ngày 28/12/2026 · Nhánh `upgrade-ui` · Mốc mã nguồn `72fe030` · [Yêu cầu thiết kế](UI_UX_GUIDELINES.md)

**29/12/2026 · Đã kiểm tra bản sửa bản đồ và biểu tượng mới bằng APK trên Galaxy A14.** [Kết quả và 4 màn hình thay đổi](#map-icon) · [QA giai đoạn 6](#phase-6) · [57 ảnh Android trước khi sửa](ui/phase-6/index.html) · [6 ảnh giai đoạn 5](ui/phase-5/index.html) · [65 ảnh 4B](ui/phase-4b/index.html) · [So sánh Home và Trip Detail](ui/pilot/index.html). Mỗi giai đoạn cần phê duyệt riêng. Quy tắc này ưu tiên hơn chỉ dẫn tự động tiếp tục tại mục 16.

## Phát hiện ban đầu theo thứ tự ưu tiên

| Mức | Bằng chứng và tác động | Hướng xử lý đề xuất |
|---|---|---|
| Cao | [Trip Detail](../assets/screenshots/step-9/itinerary.png) nằm dưới toàn bộ danh sách chuyến trong [AccountScreen](../src/features/trips/AccountScreen.tsx#L66). Mỗi chuyến thêm một hàng nút. Tên chuyến được lặp lại, còn lối vào sổ chi nằm sau toàn bộ điểm dừng. | Thu gọn vùng chọn chuyến khi xem chi tiết, giữ tạo và nhập mã dễ tìm. Đưa lối vào chi phí gần thông tin chuyến. Ưu tiên ngày đang chọn và chặng đầu. |
| Cao | Trên [Home](../assets/screenshots/step-9/home.png), khối xanh lớn nhấn tên chuyến. Điểm tiếp theo chỉ hiện ngày thứ mấy và trạng thái. Nút ghi chi sát thanh tab. Khi chưa có điểm, nút “Thêm điểm dừng” chỉ chuyển tab qua `openTrips`. | Làm nổi bật chặng hiện tại hoặc kế tiếp, hiển thị giờ khi có và dùng định dạng múi giờ sẵn có. Dùng nhãn mô tả đúng đích đến. Kiểm tra khả năng tiếp cận ghi chi khi chữ lớn. |
| Cao | [Nút xóa chặng](../src/features/trips/components/DraggableStopList.tsx#L438) cao 32. [Quay lại và chuyển tháng](../src/features/trips/components/DateRangePickerModal.tsx#L228) chỉ 36 × 36, dùng ký tự mũi tên. Chọn ngày và chuyến trên Home dùng màu nút, thiếu trạng thái chọn cho trình đọc màn hình. | Vùng chạm 44–48, tránh chồng vùng kéo, giữ xác nhận xóa. Thêm nhãn tiếng Việt và trạng thái selected, dấu hiệu ngoài màu. |
| Cao | [Xung đột](../assets/screenshots/step-9/conflict.png) mở bảng lớn trước nội dung. Dòng “Đã kết nối” vẫn xuất hiện khi có xung đột. Người dùng cần phân biệt kết nối, lưu cục bộ và kết quả gửi. | Ưu tiên thông tin cần xử lý trong dòng đầu. Giữ tự mở khi lỗi, so sánh hai bản và điều kiện cho từng hành động. Không suy ra đã đồng bộ từ trạng thái online. |
| Vừa | [Live](../assets/screenshots/step-9/overview.png) có thể hiển thị hai nút xanh chính khi có thông báo rời điểm. [Quyết toán](../assets/screenshots/step-9/balances.png) đã ghi rõ “Được nhận” và “Cần trả”, nhưng gợi ý chuyển tiền ở dưới danh sách thành viên. | Khi đến lượt triển khai, phân cấp thao tác theo thông báo hiện có. Giữ nhãn chiều tiền, kiểm tra khả năng tìm giao dịch với nhóm 8 người và tên dài. |
| Vừa | `Page` dùng ScrollView. Danh sách chuyến và ngày được dựng bằng map. `TripSummary` dùng chung giữa Home và Chi phí dù mục tiêu đọc khác nhau. | Đo trên dữ liệu dài trước khi đổi chiến lược dựng danh sách. Tách biến thể trình bày theo ngữ cảnh, giữ giao diện mặc định cho Chi phí. |

## Kiến trúc và ranh giới cần giữ

- [package.json](../package.json) khai báo Expo ~58.1.5, React Native 0.88.2, React 19.3, TypeScript ~6.0.3, React Navigation 7, Zustand 5. Có cả JavaScript ở biểu mẫu chi phí và QR. Bản đồ dùng Leaflet và WebView với biến thể web. Không cần nâng thư viện cho bản thử nghiệm.
- [App.tsx](../src/App.tsx) quản lý khởi động, font, phiên, SafeAreaView, stack và tab. Giữ `travelmate://join` khi mở mới hay đang chạy, đăng nhập nếu cần, sau đó mở tab trips với mã mời. Giữ `live(tripId)`, tham số auth và hành vi quay lại.
- [accountView.ts](../src/features/trips/accountView.ts) quyết định chuyến, chặng tiếp theo, trạng thái và sổ chi. Không tự chọn chuyến theo ngày. Biến `owner` là thành viên đang hoạt động của người dùng. Quyền chủ chuyến kiểm tra thêm `role === 'owner'`. Không thu hẹp quyền ghi chi.
- [TripDetailScreen](../src/features/trips/TripDetailScreen.tsx) giữ state theo `key={trip.id}`. Giữ ngày mặc định, khóa cuộn khi kéo, điều kiện sắp xếp (online, không chờ, không bận, ít nhất hai điểm), refresh sau sắp xếp, quyền sửa/lưu trữ và xác nhận.
- Giữ nguyên AccountProvider, engine, SQLite, NetInfo, outbox, realtime, API và backend. [SyncPanel](../src/features/trips/SyncPanel.tsx) phân biệt pending, conflict, rejected và kiểm tra phiên bản trước khi ghi đè. Giữ liên kết khoản chi với chặng từ cả Trip Detail và Live, cách chia tiền, quyết toán, VietQR và quyền vị trí/thông báo.

## Thành phần và quyết định thiết kế

1. **Tái sử dụng nền hiện có.** Giữ nguyên [theme.ts](../src/shared/theme.ts) cho các màn đang dùng. Theo quyết định điều chỉnh giai đoạn 2, bản thử nghiệm kế thừa xanh dương chủ đạo và teal phụ từ Figma, giữ Inter 400/600/700.
2. **Giới hạn ảnh hưởng.** [Layout](../src/shared/pilot/Layout.tsx) cung cấp Page, Card, SectionTitle và PageHeading. [Controls](../src/shared/pilot/Controls.tsx) cung cấp TextField, SegmentTabs với trạng thái chọn và Button cao tối thiểu 48 với disabled/busy. Giữ mặc định, bổ sung biến thể chỉ khi được duyệt. Kiểm tra pressed, focus, loading, lỗi và phản hồi thành công có căn cứ. Ưu tiên Ionicons hiện có thay ký tự điều khiển. Giữ tiến độ có nhãn của Home.
3. **Ảnh bìa.** [Trip](../src/models/Trip.ts) chưa có trường ảnh. TravelBanner dùng hình vẽ. Bản thử nghiệm cần hoạt động khi không có ảnh và không có mạng. Chỉ dùng tài sản phù hợp đã được duyệt. Không dùng ảnh kiểm thử làm dữ liệu, thêm dịch vụ ảnh hay đổi model.
4. **Tách phạm vi.** Bản thử nghiệm gồm Home và phần chi tiết trong trips, kể cả cách tiếp cận các hành động hiện có. Chưa thay toàn bộ danh sách chuyến, biểu mẫu, chi tiết từng chặng, thanh tab chung hay giao diện các module khác. Ghi lại mọi thay đổi và bằng chứng duyệt trong tài liệu này.

## Tiến độ và kế hoạch

- [x] 1 · Kiểm toán mã, luồng, bằng chứng trực quan, rủi ro và danh mục màn hình.
- [x] 2 · Đã xác định token, tương phản, cỡ chữ, khoảng cách, độ nổi và trạng thái. Giữ mặc định cũ ngoài bản thử nghiệm.
- [x] 3 · Bổ sung bộ thành phần dùng chung cho pilot, kiểm tra TypeScript và tương tác độc lập. Giữ nguyên các điểm gọi cũ.
- [x] 4A · Triển khai Home và Trip Detail. Đã chụp trước/sau trên Chrome, kiểm tra luồng và ghi giới hạn bên dưới.
- [x] **Duyệt trực quan 4A** · 28/12/2026, người dùng duyệt Home và Trip Detail và cho phép triển khai 4B.
- [x] 4B · Đã triển khai và kiểm tra theo nhóm. [Quyết định và tệp thay đổi](#phase-4b) · [Ảnh giao diện](ui/phase-4b/index.html).
- [x] 5 · Đã tinh chỉnh tương tác và khả năng tiếp cận theo yêu cầu ngày 29/12/2026. [Quyết định và kết quả](#phase-5) · [Ảnh minh họa](ui/phase-5/index.html).
- [x] 6 · Đã chạy các công cụ hiện có và kiểm tra trên Chrome, Galaxy A14. [Các mục còn mở](#phase-6) gồm nền bản đồ, lint và kiểm tra bản cài độc lập.

### Giai đoạn 2 · Quy ước cho bản thử nghiệm

[pilotTheme.ts](../src/shared/pilotTheme.ts) là nguồn giá trị cho giao diện sáng. Giai đoạn 2 chỉ định nghĩa token. Sau khi duyệt 4A, giai đoạn 4B đã đồng bộ màu nền, chữ, đường viền và phản hồi trong [theme.ts](../src/shared/theme.ts).

| Nhóm | Cách dùng |
|---|---|
| Bảng màu | Các dải primary, secondary, light, dark và ba nhóm trạng thái được chép theo thứ tự trái sang phải từ ảnh Figma. Component dùng token theo vai trò. Nền #F8FAFC, bề mặt trắng, chữ #1F2024, chữ phụ #515258. Dùng controlBorder cho viền cần nhận biết, divider cho đường phân cách nhẹ. |
| Xanh dương | #006FFD cho nhận diện. Dùng #0063DF cho nút chữ trắng, điều hướng, focus và viền ngày đang chọn. Nút chính chuyển sang #0054BE khi nhấn. Nền lựa chọn #EAF2FF đi với chữ #0054BE. |
| Teal | #0D9488 cho thanh tiến độ và điểm nhấn Live, #0F766E cho chữ trên nền #E6F7F5. |
| Trạng thái | #298267, #E86339 và #ED3241 là điểm nhấn trang trí cho thành công, cảnh báo và lỗi. Dùng foreground và background cùng nhóm cho nội dung cần đọc. Giữ nhãn chữ, không dựa riêng vào màu. |
| Chữ | Inter 400/600/700. Cỡ chữ và chiều cao dòng lần lượt là 28/36 cho display, 24/32 cho tên màn, 18/26 cho tiêu đề mục và số tiền, 16/24 cho tiêu đề thẻ và nội dung, 14/21 cho nhãn và chữ phụ, 12/18 cho chú thích. Cho phép phóng chữ và xuống dòng. |
| Bố cục | Lề 16 hoặc 12 khi hẹp, nội dung rộng tối đa 640, đệm thẻ 16, đệm trường 12, khoảng cách mục 24, hàng 12, nội dung cùng hàng 8. Nút cao tối thiểu 48, vùng chạm tối thiểu 44. |
| Hình khối | Bo góc 8/12/16/20 cho chi tiết nhỏ, điều khiển, thẻ và sheet. Chỉ dùng round cho hình tròn. Thẻ standard và highlighted phẳng. Chỉ dùng bóng raised cho lớp nổi floating. |
| Biểu tượng | Ionicons đã nạp trong App, cỡ 16/20/24 cho nội dung, hành động và điều hướng. Thêm nhãn truy cập cho nút chỉ có icon. Kèm dấu chọn và trạng thái selected cho lựa chọn đang bật. |
| Trạng thái | Nút primary, secondary, outline, quiet và danger có màu nhấn riêng. Dùng cặp disabled thay cho giảm opacity cả nút. Khi tải giữ kích thước, báo busy và chặn nhấn lặp. Focus có viền 2 cách 2 trên nền sáng. Trường lỗi cần cả thông báo và viền. |
| Phản hồi | Ghép màu info/success/warning/error với văn bản và icon theo dữ liệu thật. Phân biệt offline, pending, syncing và lỗi. Chỉ báo thành công khi trạng thái thực tế cho phép. |

### Giai đoạn 3 · Thành phần dùng chung

[Điểm nhập pilot](../src/shared/pilot/index.ts) ban đầu cung cấp 17 thành phần. Trong giai đoạn 3, bảy thành phần kế thừa kiểu props từ Primitives và Navigation qua import type. Trong 4A chỉ Home và Trip Detail dùng bộ mới. Giai đoạn 4B bổ sung FormHeader và mở rộng phạm vi sử dụng. Sau khi dọn mã, các kiểu props nằm trực tiếp trong Controls và Layout, giữ nguyên cách gọi.

| Nhóm | Thành phần và cách sử dụng |
|---|---|
| [Điều khiển](../src/shared/pilot/Controls.tsx) | Button có 5 biến thể, IconButton cần nhãn truy cập, Icon lấy tên từ theme. ChoiceChip nhận selected từ bên ngoài. SegmentTabs nhận labels, selected, onSelect và chuyển sang cột khi fontScale > 1,4. TextField giữ props của TextInput và callback focus/blur. |
| [Bố cục](../src/shared/pilot/Layout.tsx) | Page giữ padded, scrollEnabled và xử lý bàn phím. PageHeading, SectionTitle và Divider phân cấp nội dung. Card có standard, highlighted và floating. ModalSurface có dialog và sheet. Bên gọi cung cấp nút đóng, xác nhận, điều kiện đóng và xử lý quyền. |
| [Phản hồi](../src/shared/pilot/Feedback.tsx) | StatusMessage dùng cho tải, lỗi, offline và đồng bộ, có thể chứa hành động do bên gọi truyền vào. StatusTag luôn có chữ. ProgressBar không hiển thị khi tổng không hợp lệ. EmptyState nhận nội dung và hành động. AvatarGroup hiển thị tối đa ba chữ đầu và số người còn lại. |

**Phạm vi ban đầu của 4A** · Chọn component theo nhánh hiển thị của AccountScreen. Không thay import hàng loạt trong các file dùng chung với Chi phí, Live hoặc các modal. Để accountView và engine tiếp tục cung cấp dữ liệu, trạng thái và hành động. Chưa thay TravelBanner của onboarding/auth, thanh tab toàn ứng dụng, thẻ nghiệp vụ hay các bộ chọn ngày giờ.

### Giai đoạn 4A · Đã duyệt ngày 28/12/2026

| Màn hình | Trước | Sau |
|---|---|---|
| Home | [320](ui/pilot/before/home-320.png) · [375](ui/pilot/before/home-375.png) · [430](ui/pilot/before/home-430.png) | [320](ui/pilot/after/home-320.png) · [375](ui/pilot/after/home-375.png) · [430](ui/pilot/after/home-430.png) |
| Trip Detail | [320](ui/pilot/before/itinerary-320.png) · [375](ui/pilot/before/itinerary-375.png) · [430](ui/pilot/before/itinerary-430.png) | [320](ui/pilot/after/itinerary-320.png) · [375](ui/pilot/after/itinerary-375.png) · [430](ui/pilot/after/itinerary-430.png) |

- [Home](../src/features/home/AccountOverview.tsx) dùng một [ảnh phong cảnh](../assets/travel-coast.jpg) minh họa đóng gói sẵn, không suy đoán địa điểm. Chạm ảnh hoặc chặng kế tiếp sẽ mở tab Chuyến đi. Giờ lấy từ scheduledAt theo múi giờ chuyến. Giữ tổng, ba khoản chi gần nhất và điều kiện cho phép ghi chi.
- [Trip Detail](../src/features/trips/TripDetailScreen.tsx) thu gọn vùng đầu, đặt lối vào sổ chi cạnh lịch trình. Ở bản chụp 375 × 812, chặng đầu và nút thêm điểm đã hiện trước khi cuộn. Giữ nguyên ba chế độ lịch, trình tự thao tác, quyền và các hộp thoại.
- [AccountScreen](../src/features/trips/AccountScreen.tsx) chỉ dùng pilot cho Home và khi có chuyến được chọn trong tab trips. Một chuyến hiển thị tên một lần. Nhiều chuyến dùng hàng chọn cuộn ngang, giữ đầy đủ tên trong tiêu đề và nhãn truy cập. [SyncPanel](../src/features/trips/SyncPanel.tsx) thu gọn thành nút đám mây khi online, không có lỗi hay thay đổi chờ gửi. Chạm để xem chi tiết. Khi cần xử lý, hiện văn bản và giữ các lựa chọn sẵn có.
- [Controls](../src/shared/pilot/Controls.tsx) hỗ trợ giới hạn số dòng nhãn khi yêu cầu. [Layout](../src/shared/pilot/Layout.tsx) dùng cỡ chữ tiêu đề 20 dưới 360 px. Không đổi theme toàn cục, quy tắc chọn chuyến, engine, API, lưu trữ hay thuật toán.

**Nguồn ảnh** · Dùng công cụ imagegen tích hợp, xuất JPEG 1200 px để sử dụng cục bộ. Prompt cuối cùng được lưu dưới đây.

> Ultra-wide 2.7:1 premium photographic travel banner, aerial view of a tropical mountain coastline at dawn. A serpentine coastal road running along a lush forested peninsula slopes down from left across the middle of the frame to a stunning turquoise bay and a tiny white sailboat at right. Misty receding layers of blue mountains, soft honey sunlight from top right glinting across the water. Rich deep indigo and teal shadows on the left third for legibility, luminous sunny pastel horizon on right. Natural editorial travel photography, striking yet calm. No text, borders, UI, gradients, graphics, people or landmarks.

### Checklist giao diện

Các ô đánh dấu phần giao diện đã cập nhật. Phạm vi kiểm thử từng luồng và giới hạn thiết bị được ghi trong nhật ký bên dưới. [Điều hướng](../src/App.tsx#L94) có 7 route stack gồm container `main` và 4 tab con.

- [x] Khởi động, tải font, lỗi mở ứng dụng và thử lại.
- [x] `onboarding` → `survey` → `auth` gồm guest, login, register, upgrade, rename nội bộ và lỗi nhập liệu.
- [x] `main/home` · 4A đã duyệt. AccountOverview, đổi chuyến, tóm tắt, chặng kế tiếp, tiến độ, chi gần đây, chưa có chuyến.
- [x] `main/trips` · Danh sách, tạo/sửa TripFormModal, DateRangePickerModal, JoinTripModal.
- [x] Trip Detail trong trips · 4A đã duyệt. Tổng quan, lối vào thành viên, Live/tổng kết, chọn ngày, chuyển chế độ, sổ chi. Đã hoàn thiện các chặng và hộp thoại ở 4B.
- [x] DraggableStopList, ItineraryHourlyView, StopFormModal, chọn giờ, LocationPicker và bản đồ.
- [x] InviteMembersModal · Mời, QR, chia sẻ, thu hồi, xóa thành viên, chuyển quyền, rời nhóm và xác nhận.
- [x] `live` · AccountLiveTrip/LiveContent, tổng quan, lịch trình, bản đồ native/web, quyền, theo dõi nền, thông báo đến/rời, thông tin điểm, tổng kết.
- [x] `main/expenses` · AccountExpenses, sổ chi, sửa số tiền, xác nhận xóa, ExpenseBottomSheet từ Home/chi phí/chặng/Live.
- [x] Quyết toán · SettlementPanel, VietQRModal, BankForm, QRCodeView, thiếu thông tin và ngoại tuyến.
- [x] `main/profile` · Hồ sơ, tài khoản ngân hàng, nâng cấp, đổi tên.
- [x] `settings` và `logout` · Tùy chọn, monitoring, xác nhận/hủy đăng xuất.
- [x] Dùng chung · Header, tab, các nút và trường nhập, trạng thái trống/tải/lỗi, SyncPanel, chưa có cache, chờ gửi, mất kết nối, xung đột, từ chối và thử lại.

## Nhật ký kiểm chứng

**Giai đoạn 1** · Đối chiếu route, thành phần và điều kiện hiển thị trong mã với 5 ảnh Chrome 375 × 812 có sẵn được liên kết ở bảng trên. [Nguồn ảnh](../assets/screenshots/step-9/README.md) dùng dữ liệu kiểm thử. Đây là tư liệu cũ, chưa xác nhận hình ảnh trên bản build hiện tại. ADB không liệt kê thiết bị. Chưa chạy app, typecheck, test tự động, đo hiệu năng hay kiểm tra trình đọc màn hình.

**Giai đoạn 2 · 28/12/2026** · `pnpm typecheck` đạt, `pnpm test` đạt 53/53. Chạy riêng `node --experimental-strip-types --test tests/ui/pilotTheme.test.mjs` đạt 3/3 sau khi đổi chữ đỏ của pilot từ #BB2020 sang #991B1B vì nền nhấn #FECACA ban đầu chỉ đạt 4,35:1. [Bài kiểm tra](../tests/ui/pilotTheme.test.mjs) đặt ngưỡng 4,5:1 cho các cặp chữ/nền và 3:1 cho viền điều khiển, đồng thời kiểm tra kích thước tối thiểu và chiều cao dòng. Node 22 cảnh báo tự nhận diện ES module. Chưa kiểm chứng kết quả hiển thị trên thiết bị, bóng, font tiếng Việt phóng lớn hay vùng chạm thực tế.

**Điều chỉnh giai đoạn 2 · 28/12/2026** · Đã duyệt hướng màu Figma cho bộ token. Thay đề xuất teal chủ đạo ban đầu. TypeScript đạt, bộ test hiện có đạt 53/53, kiểm tra theme đạt 4/4 gồm tương phản thanh tiến độ tối thiểu 3:1. Mã màu lấy từ ảnh, chưa đối chiếu với file Figma gốc. Chưa áp dụng vào component hoặc màn hình. Vẫn cần duyệt trực quan 4A.

**Giai đoạn 3 · 28/12/2026** · `pnpm typecheck` đạt. `pnpm test` đạt 53/53. `node --experimental-strip-types --test tests/ui/*.test.mjs` đạt 5/5 gồm 4 bài kiểm tra theme và 1 [kiểm thử Chrome](../tests/ui/components.web.test.mjs) trên [bộ mẫu độc lập](../tests/ui/components.web.tsx). Lệnh này cần Chrome và dùng esbuild đi kèm tsx. Bộ mẫu nạp trực tiếp font Inter và Ionicons cục bộ bằng FontFace.

- Kiểm tra vùng chạm và vị trí tab ở chiều rộng 320, 375, 430. Sửa hiện tượng tab thứ ba xuống hàng ở 320 bằng cách chia đều chiều rộng, đánh dấu lựa chọn bằng gạch dưới. Kiểm tra nhấn, disabled/busy, đổi tab, chip, nhập tiếng Việt, thông báo lỗi, viền focus, giá trị tiến độ và mở/đóng dialog, sheet. Dùng thuộc tính ARIA để trình duyệt nhận đúng trạng thái.
- Mô phỏng chữ 28 px ở chiều rộng 320 trên Chrome để kiểm tra tràn nút và tab. Chưa kiểm thử toàn ứng dụng, fontScale thực, TalkBack/VoiceOver, bàn phím hay safe area trên Android/iOS. Kết quả này chưa thay thế duyệt trực quan 4A.

**Giai đoạn 4A · 28/12/2026** · Đã chạy bản xuất Expo web với Chrome và máy chủ kiểm thử cục bộ, dữ liệu kiểm thử tách khỏi tài khoản thật. [Kịch bản E2E](../tests/e2e/auth.ts) đạt trước và sau khi sửa. Sau khi sửa đã mở rộng kiểm tra mất mạng trước lần tải đầu, kết nối lại, chạm ảnh bìa, tạo thêm chuyến tên dài, chuyển chuyến từ hai tab và đối chiếu chi phí. Các luồng tạo chuyến, sửa và kéo thả chặng, nhập mã, hai thành viên, xung đột, ghi chi offline, Live và quyết toán đều qua kiểm tra. TypeScript đạt, test hiện có 53/53 và kiểm tra UI 5/5.

- [Trang so sánh](ui/pilot/index.html) mở được ngoại tuyến cùng hai thư mục ảnh. Đã kiểm tra tải và kích thước 21 ảnh gồm 6 trước và 15 sau. [Tiện ích chụp](../tests/e2e/screens.mjs) chỉ ghi bộ ảnh này khi có TM_PILOT_DIR. Để tái tạo trên PowerShell, đặt `$env:TM_PILOT_DIR='.expo/pilot-review'` rồi chạy `pnpm test:web`.
- Ảnh minh họa các trạng thái [trống](ui/pilot/after/home-empty-375.png), [chưa có chặng](ui/pilot/after/trip-empty-375.png), [đổi ngày](ui/pilot/after/day-two-375.png), [thành viên](ui/pilot/after/member-home-375.png), [nhiều chuyến](ui/pilot/after/multiple-320.png), [offline](ui/pilot/after/home-offline-375.png), [chưa có cache](ui/pilot/after/no-cache-375.png), [xung đột](ui/pilot/after/conflict-375.png) và [đi hết lịch trình](ui/pilot/after/finished-375.png). Đã thử phóng chữ trên web cho nút ghi chi. Chưa kiểm riêng chuyến quá ngày kết thúc.
- ADB không có thiết bị. Cần kiểm tra tiếp trên Android/iOS với TalkBack, VoiceOver, phóng chữ hệ thống, safe area và bàn phím. Nút xóa trong DraggableStopList được chuyển sang 4B. Người dùng đã duyệt trực quan 4A trước khi bắt đầu 4B.

<a id="phase-4b"></a>
### Giai đoạn 4B · 28/12/2026

Đã hoàn thành các nhóm màn hình còn lại trên nhánh `upgrade-ui`. [Thư viện 65 ảnh](ui/phase-4b/index.html) dùng dữ liệu thử nghiệm và mở được từ thư mục dự án. Giữ bộ ảnh đối chiếu 4A và thư mục ảnh cũ riêng biệt.

#### Quyết định giao diện

- Dùng lại Inter, Ionicons, ảnh bờ biển cục bộ và bảng màu đã duyệt. Xanh dương dành cho hành động, xanh ngọc cho trạng thái kết nối. Thêm nhãn hoặc biểu tượng để phân biệt trạng thái. Giữ tên thư mục `pilot` để tránh thay đổi đường dẫn nhập. FormHeader dùng chung cho biểu mẫu toàn màn hình.
- [Chuyến đi](ui/phase-4b/index.html#trips) dùng chung tiêu đề và bộ chọn. Tách vùng sửa chặng khỏi ghi chi và xóa. Giữ cơ chế kéo thả, ngày mặc định và điều kiện sắp xếp. [Thành viên](ui/phase-4b/index.html#members) tách mã mời, chia sẻ và thu hồi. Các thao tác hiện theo quyền hiện có.
- [Hành trình](ui/phase-4b/index.html#live) ưu tiên chặng hiện tại, tiến độ và thao tác tiếp theo. Trạng thái mạng, hàng đợi và lỗi lấy từ phiên đang mở. Giữ cơ chế định vị, quyền hệ thống và tính tổng chi toàn chuyến.
- [Chi phí](ui/phase-4b/index.html#expenses) đặt số tiền ở đầu biểu mẫu, nút lưu ngoài vùng cuộn. Hiện người trả, người nhận và số tiền trước danh sách số dư. Giữ quy tắc chia, điều kiện quyết toán, cách tạo VietQR và cảnh báo xác minh người nhận.
- [Tài khoản](ui/phase-4b/index.html#account) dùng ảnh chung khi giới thiệu và đăng nhập. Cài đặt nhóm thông báo, quyền riêng tư, tùy chọn và tài khoản. [Đồng bộ](ui/phase-4b/index.html#sync) phân biệt mất mạng, chưa có dữ liệu, chờ gửi và xung đột.
- Giữ kích thước biểu tượng tab 20 px. Khi thử 22 px, kiểm tra chiều cao nhãn phát hiện chữ “Trang chủ” bị cắt ở 320 px. Biểu tượng được tô đầy khi chọn.

#### Tệp thay đổi trong 4B

| Thư mục | Tệp đã sửa |
|---|---|
| `src` | App.tsx |
| `src/shared` | theme.ts, pilotTheme.ts, TravelBanner.tsx, pilot/Layout.tsx, pilot/index.ts |
| `src/features/trips` | AccountScreen.tsx, TripDetailScreen.tsx, SyncPanel.tsx |
| `src/features/trips/components` | TripFormModal.tsx, DateRangePickerModal.tsx, StopFormModal.tsx, LocationPicker.tsx, DraggableStopList.tsx, ItineraryHourlyView.tsx, InviteMembersModal.tsx, JoinTripModal.tsx |
| `src/features/live-trip` | AccountLiveTrip.tsx, LiveTrip.tsx, map/TripMap.tsx |
| `src/features/expenses` | AccountExpenses.tsx, ExpenseBottomSheet.js, SettlementPanel.tsx, vietqr/BankForm.tsx, vietqr/VietQRModal.tsx |
| `src/features/auth` | AuthScreens.tsx, LogoutScreen.tsx |
| `src/features/onboarding` | OnboardingScreen.tsx, SurveyScreen.tsx |
| `src/features/profile`, `src/features/settings` | ProfileScreen.tsx, SettingsScreen.tsx |
| `docs` | UI_UX_AUDIT.md |

Tạo [docs/ui/phase-4b/index.html](ui/phase-4b/index.html) và [65 ảnh PNG](ui/phase-4b/screens/). Không thêm thư viện hay sửa API, lưu trữ, thuật toán chia tiền hoặc mã kiểm thử của dự án.

#### Kết quả và giới hạn

- `pnpm typecheck`, `pnpm test` (53/53), `node --experimental-strip-types --test tests/ui/*.test.mjs` (5/5), `pnpm test:map`, xuất Expo web và `git diff --check -- src` đều đạt. Kiểm tra bổ sung `pnpm exec tsc --noEmit --noUnusedLocals` báo TS6133 cho import `createClient` tồn tại từ trước ở `src/api/index.ts` dòng 4, ngoài phạm vi giao diện.
- Chạy [kịch bản E2E](../tests/e2e/auth.ts) trên Chrome ở 375 × 812 và 320 × 812 với backend kiểm thử cục bộ. Bản chạy tạm trỏ vào thư mục xuất riêng trong `.expo`, chặn tải nền bản đồ và ghi ảnh riêng. Giữ các điều kiện kiểm tra. Cả hai lượt đều đạt. Đã kiểm tra nhãn tab ở 320, 375 và 412 px.
- Bao gồm tài khoản khách, đăng ký, nâng cấp, đăng nhập, đăng xuất, cài đặt, tạo và sửa chuyến, kéo thả chặng, mời và tham gia, quyền thành viên, xung đột, chi phí đồng bộ giữa hai phiên, quyết toán và tạo VietQR. Đã thử Live ngoại tuyến, định vị mô phỏng, đến/rời điểm và kết nối lại. Đã kiểm tra sáu nhóm ảnh, tải và kích thước của cả 65 ảnh, cùng khung xem 375 × 812.
- ADB không liệt kê thiết bị. Chưa xác minh trải nghiệm Android/iOS thực tế, bàn phím, vùng an toàn, phóng chữ hệ thống, TalkBack/VoiceOver, GPS nền, thông báo hay chuyển tiền thật. Bản đồ trong ảnh thiếu nền trực tuyến. Mã QR và mã mời chỉ dùng cho kiểm thử.
- Giai đoạn 4B kết thúc ngày 28/12/2026. Người dùng cho phép thực hiện giai đoạn 5 ngày 29/12/2026.

<a id="phase-5"></a>
### Giai đoạn 5 · Tinh chỉnh trải nghiệm · 29/12/2026

[Thư viện ảnh Phase 5](ui/phase-5/index.html) minh họa sáu tình huống trên màn hình rộng 320 px. Bộ ảnh 4A và 4B được giữ nguyên để tham khảo.

#### Checklist và quyết định

- [x] **Điều hướng** · Dùng cùng tiêu đề và nút quay về chuyến đi ở Live và tổng kết. Giữ nút về trang chủ. Thanh tab nhường chỗ khi mở bàn phím và có thêm chiều cao khi tăng cỡ chữ hệ thống.
- [x] **Phản hồi thao tác** · Nút lưu và xác nhận thể hiện trạng thái đang xử lý. Thêm nút lên và xuống cạnh chặng, dùng chung hàm đổi thứ tự, quyền và điều kiện đồng bộ với kéo thả. Vô hiệu hóa hướng vượt khỏi danh sách.
- [x] **Đang tải** · Phân biệt mở dữ liệu máy, tải chuyến lần đầu, đồng bộ và tính tuyến đường bằng thông báo và chỉ báo tiến trình.
- [x] **Trạng thái trống** · Sổ chi hướng dẫn nhập khoản đầu tiên. Lịch trình cho biết khi cần thêm điểm, chờ đồng bộ hoặc cần kết nối để sắp xếp.
- [x] **Lỗi nhập liệu** · Liên kết thông báo với trường lỗi trên web, dùng gợi ý và thông báo lỗi trên native. Trả con trỏ về trường sai khi xác thực, ghi chi hoặc bỏ trống tên chuyến hay địa điểm. Phím tiếp theo chuyển qua các trường tài khoản.
- [x] **Ngoại tuyến** · Chi tiết đồng bộ cho biết dữ liệu trên máy, thời điểm cập nhật nếu có và khoản đang chờ gửi. Hiện số thay đổi chưa đồng bộ cả khi tổng kết. Chỉ hiện nút đồng bộ mạng khi có kết nối. Giữ thao tác thử mở lại dữ liệu máy khi lỗi cục bộ.
- [x] **Khả năng tiếp cận** · Bổ sung nhãn theo chặng và đơn vị giờ, phút. Ngày đầu và cuối cùng của khoảng chọn được gạch chân. Giờ, phút được chọn có gạch chân và tự cuộn vào vùng nhìn thấy. Có thể đổi thứ tự bằng bàn phím trên web.
- [x] **Chuyển động** · Dùng AccessibilityInfo một lần ở gốc ứng dụng. Theo dõi thay đổi tùy chọn giảm chuyển động và mặc định giảm khi chưa đọc được. Áp dụng cho điều hướng, hộp thoại, thanh tab và hiệu ứng dịch chặng. Khi giảm chuyển động, thẻ vẫn đi theo ngón tay lúc kéo.
- [x] **Bố cục** · Cho các mốc giờ xuống dòng. Trên màn hình hẹp, lịch bảy cột có ô 44 px ở chiều rộng 320 px. Dùng vùng an toàn ở các biểu mẫu và bảng trượt. Tiêu đề ghi chi cuộn cùng nội dung, nút lưu vẫn ở cuối vùng nhìn.

Giữ bảng màu và quy ước đã duyệt. Không thêm phụ thuộc, sửa điều kiện xác thực, thuật toán chia tiền, quy tắc phân quyền, lưu trữ hay cơ chế đồng bộ.

#### Tệp thay đổi

| Thư mục | Tệp đã sửa |
|---|---|
| `src` | App.tsx |
| `src/shared` | pilotTheme.ts, pilot/Controls.tsx, pilot/Layout.tsx, pilot/index.ts |
| `src/features/auth` | AuthScreens.tsx |
| `src/features/expenses` | AccountExpenses.tsx, ExpenseBottomSheet.js, vietqr/VietQRModal.tsx |
| `src/features/live-trip` | LiveTrip.tsx |
| `src/features/trips` | AccountScreen.tsx, SyncPanel.tsx, TripDetailScreen.tsx |
| `src/features/trips/components` | DateRangePickerModal.tsx, DraggableStopList.tsx, InviteMembersModal.tsx, JoinTripModal.tsx, StopFormModal.tsx, TripFormModal.tsx |
| `tests` | e2e/auth.ts, ui/components.web.tsx, ui/components.web.test.mjs |
| `docs` | UI_UX_AUDIT.md |

Tạo [Motion.tsx](../src/shared/pilot/Motion.tsx), [trang xem ảnh](ui/phase-5/index.html) và sáu ảnh gồm [sắp xếp](ui/phase-5/reorder.png), [chọn giờ](ui/phase-5/time-picker.png), [ngoại tuyến](ui/phase-5/offline-expanded.png), [tổng kết](ui/phase-5/summary.png), [đăng ký](ui/phase-5/auth-register-error.png) và [ghi chi](ui/phase-5/amount-short.png).

#### Kiểm tra trong giai đoạn 5

- Đạt `pnpm typecheck`, `pnpm test` (53/53), `node --experimental-strip-types --test tests/ui/*.test.mjs` (5/5), xuất Expo web và `git diff --check -- src tests`. Kiểm thử UI bao gồm đổi tùy chọn giảm chuyển động khi đang chạy, liên kết ô nhập với lỗi, phóng chữ mô phỏng và kích thước 320, 375, 430 px.
- [Kịch bản Chrome](../tests/e2e/auth.ts) đạt ở 320 × 812 và 375 × 812. Lượt 375 bật giảm chuyển động, thử thu khung ghi chi còn 320 × 400. Đã kiểm tra chọn giờ, đổi chặng bằng phím Enter và kéo thả, điều hướng ô nhập, lỗi số tiền, xem hàng đợi ngoại tuyến, kết nối lại, quyền thành viên, xung đột và quyết toán. Bản chạy tạm dùng thư mục xuất và chụp ảnh riêng trong `.expo`, máy chủ thử nghiệm cục bộ, GPS mô phỏng và chặn tải nền bản đồ. Đã kiểm tra tải sáu ảnh và khung xem 375 × 812.
- Lệnh bổ sung `pnpm exec tsc --noEmit --noUnusedLocals` vẫn báo TS6133 ở `src/api/index.ts` dòng 4 cho import `createClient` có từ trước. Node cảnh báo về cách nhận dạng ES module. Git cảnh báo chuyển đổi xuống dòng ở AccountOverview.tsx từ giai đoạn trước.
- ADB không liệt kê thiết bị. Khung 320 × 400 chỉ mô phỏng vùng nhìn bị thu hẹp. Cần kiểm tra bàn phím, vùng an toàn, phóng chữ hệ thống, VoiceOver/TalkBack, cử chỉ native và GPS thực tế khi có thiết bị.
- Kết thúc giai đoạn 5. Người dùng duyệt thực hiện giai đoạn 6 ngày 29/12/2026.

<a id="phase-6"></a>

### Giai đoạn 6 · Kiểm thử và sửa lỗi · 29/12/2026

Đã kiểm tra trên Samsung Galaxy A14 (Android 15, Expo Go 58.0.7) và Chrome. Phiên thử dùng backend cục bộ, PGlite và tài khoản mẫu. Đã đăng xuất khách, gỡ hai cổng chuyển tiếp ADB và dừng máy chủ thử nghiệm sau khi kiểm tra. [Bộ ảnh Android](ui/phase-6/index.html) chia thành bảy nhóm. Ảnh đã bỏ thanh hệ thống và thu nhỏ 50% để lưu trong tài liệu.

#### Kiểm tra theo luồng

| Luồng | Phạm vi đã xác minh |
|---|---|
| [Tài khoản](ui/phase-6/index.html#auth) và [cài đặt](ui/phase-6/index.html#sync) | Android khởi động mới, khảo sát, biểu mẫu xác thực, bàn phím, phiên khách, hồ sơ, cài đặt, đăng xuất về màn chào. Chrome kiểm tra cả đăng ký, đăng nhập, lỗi nhập, đổi tên và nâng cấp tài khoản khách. |
| [Quản lý chuyến](ui/phase-6/index.html#trips) và [thành viên](ui/phase-6/index.html#group) | Điều hướng tab và quay lại, Home trống và có dữ liệu, tạo/sửa chuyến, chọn ngày, tham gia bằng mã, phân biệt quyền trưởng đoàn và thành viên. Chrome dùng hai phiên để kiểm tra cộng tác và cập nhật trực tiếp. |
| [Lịch trình](ui/phase-6/index.html#itinerary) | Tạo/sửa điểm, cảnh báo trùng giờ, chọn giờ, ghim vị trí, xem theo giờ, đổi thứ tự bằng nút và kéo thả. Đã xem xác nhận xóa và lưu trữ trên Android. |
| [Live](ui/phase-6/index.html#live) | Chọn chặng thủ công, xem thông tin điểm, theo dõi tiến độ và hoàn tất 2/2 chặng. Đã xem lời nhắc quyền vị trí. Chrome mô phỏng các sự kiện GPS. Chưa xác minh nền bản đồ tải thành công trên Android. |
| [Ghi chi và quyết toán](ui/phase-6/index.html#money) | Kiểm tra bàn phím số, báo thiếu tiền, ghi chi theo chặng, chia 81.000 ₫ cho hai người, gợi ý 40.500 ₫, hiển thị QR dữ liệu mẫu. Thêm 19.000 ₫, sổ chi hiện 100.000 ₫. Kiểm tra giao diện sửa và xóa. Không giao dịch tiền thật. |
| [Đồng bộ](ui/phase-6/index.html#sync) | Android ngắt riêng kết nối tới máy chủ thử, kiểm tra khoản chi chờ gửi và kết nối lại. Chrome mô phỏng ngoại tuyến có và chưa có dữ liệu cục bộ, thử lại, cập nhật từ phiên khác và xử lý xung đột. |

#### Tệp thay đổi và lý do

- [AccountOverview.tsx](../src/features/home/AccountOverview.tsx) chuyển đệm vào phần nội dung bên trong để loại bỏ dải nền thừa ở cạnh phải và đáy thẻ [Home](ui/phase-6/home.png).
- [SyncPanel.tsx](../src/features/trips/SyncPanel.tsx) ẩn dòng trạng thái cập nhật trực tiếp khi có [lỗi gửi](ui/phase-6/sync-failure.png). Giữ nguyên cách lưu, thử lại và xử lý xung đột.
- [LiveTrip.tsx](../src/features/live-trip/LiveTrip.tsx) phân biệt điểm chưa có tọa độ và thiết bị chưa xác định được vị trí. Khi kiểm thử, nút dịch chuyển lúc đồng bộ đã dẫn tới mở nhầm Google Maps. Đưa thông báo xuống dưới cụm nút và đối chiếu vị trí [trước](ui/phase-6/stable-before.png), [trong](ui/phase-6/stable-during.png) và [sau đồng bộ](ui/phase-6/stable-after.png).
- [ExpenseBottomSheet.js](../src/features/expenses/ExpenseBottomSheet.js) đặt con trỏ sau khi bảng hiện trên Android. Đưa nội dung về đầu khi đủ chỗ để giữ [tiêu đề, chặng và nút lưu khi bàn phím mở](ui/phase-6/live-expense.png).
- [firebase.ts](../src/monitoring/firebase.ts) bổ sung nhận diện Expo Go trước khi nạp Firebase để tránh lỗi thiếu mô-đun native khi khởi động. Giữ nguyên cấu hình và lựa chọn đồng ý trên bản Android độc lập.
- [components.web.test.mjs](../tests/ui/components.web.test.mjs) chờ lớp phủ thực sự hiển thị và nhận tương tác trước khi kiểm tra hiệu ứng. Giữ nguyên điều kiện kiểm tra giảm chuyển động.
- Cập nhật [hướng dẫn](UI_UX_GUIDELINES.md), nhật ký này và tạo [index.html cùng 57 tệp PNG](ui/phase-6/index.html) trong `docs/ui/phase-6/`. Không thay API, cơ sở dữ liệu, quy tắc phân quyền, tính tiền hoặc thuật toán đồng bộ.

#### Kết quả công cụ

| Kiểm tra | Kết quả |
|---|---|
| `pnpm typecheck`, `pnpm typecheck:models`, `npm --prefix backend run typecheck` | Đạt cả ba. `git diff --check -- src tests` đạt. |
| `pnpm test`, `pnpm test:api`, `pnpm test:monitoring`, `npm --prefix backend test`, `node --experimental-strip-types --test tests/ui/*.test.mjs` | Đạt lần lượt 53, 14, 3, 17 và 5 bài, tổng 92/92. |
| `pnpm test:map` | Đạt kiểm tra trang Leaflet, tin nhắn WebView giả lập, cập nhật GPS và giao diện khi thiếu mạng. |
| Xuất Expo | Xuất thành công web và gói JavaScript Hermes Android vào `.expo/qa6/export`. Chưa tạo APK. |
| [Kịch bản web](../tests/e2e/auth.ts) | Đạt 3 lượt ở 320, 375 và 430 × 812 px. Dùng bản sao tạm trỏ tới thư mục xuất riêng, giữ nguyên các điều kiện kiểm tra. Có 65 ảnh mỗi lượt trong thư mục tạm, gồm một khung 320 px cố định cho phiên thứ hai. |
| Trang ảnh QA | Chrome giải mã đủ 57 ảnh, kiểm tra liên kết ảnh và mục, không tràn ngang ở 320, 375, 430 và 1280 px. |

#### Việc còn mở

- [x] **Nền bản đồ trên A14.** [Ảnh lỗi ban đầu](ui/phase-6/map-retry.png) · [Đã xác minh nguồn dự phòng trên APK](#map-icon).
- [ ] Chưa có lệnh hoặc cấu hình lint trong dự án. Kiểm tra bổ sung `pnpm exec tsc --noEmit --noUnusedLocals` báo TS6133 tại [src/api/index.ts dòng 4](../src/api/index.ts#L4) cho import `createClient` có từ trước. Giữ nguyên tệp ngoài phạm vi.
- [ ] Chưa kiểm tra iOS, kích thước thiết bị Android khác, phóng chữ hệ thống, TalkBack/VoiceOver, GPS thực và chạy nền, thông báo hệ thống hay dữ liệu Firebase trên bản cài độc lập. Không cấp quyền mới trên máy thử.

**Dừng ở giai đoạn 6.** Chưa có đề xuất nào cần thay đổi nghiệp vụ từ đợt QA này. Chờ người dùng duyệt phạm vi tiếp theo.

<a id="map-icon"></a>

### Kiểm tra bổ sung trước phát hành · 29/12/2026

Theo yêu cầu bổ sung, chỉ lưu ảnh bốn màn hình đã sửa. Ảnh chụp trên Samsung Galaxy A14, Android 15, đã bỏ hai thanh hệ thống và thu nhỏ 50%.

| [Chào mừng](ui/map-icon/welcome.png) | [Đăng nhập](ui/map-icon/login.png) | [Bản đồ Live](ui/map-icon/map-city.png) | [Chỉnh ghim](ui/map-icon/pin.png) |
|---|---|---|---|
| ![Biểu tượng ở màn chào](ui/map-icon/welcome.png) | ![Biểu tượng ở biểu mẫu](ui/map-icon/login.png) | ![Cầu Rồng trên sông Hàn](ui/map-icon/map-city.png) | ![Ghim sau khi di chuyển](ui/map-icon/pin.png) |

- [x] **Nền bản đồ.** Cả máy tính và điện thoại đều không phân giải được `tile.openstreetmap.org` trên mạng thử. Giữ OpenStreetMap làm nguồn chính. Khi toàn bộ ô nền lỗi hoặc tải quá 10 giây, dùng [OpenFreeMap với MapLibre](https://openfreemap.org/quick_start/) trong cùng bản đồ Leaflet. Chỉ tải dữ liệu bản đồ từ xa, đóng gói mã JavaScript và CSS cùng ứng dụng. Khi nguồn dự phòng được dùng, dịch vụ nhận yêu cầu ô bản đồ theo vùng đang xem. Thiếu WebGL 2 hoặc mất cả hai nguồn thì vẫn có thể thử lại. Giữ nguyên tọa độ, tuyến đường và xử lý thao tác.
- [x] **Biểu tượng.** Dùng [icon.png](../assets/icon.png) do người dùng cung cấp cho Android và TravelBanner. Giữ nền trắng và lề 20% mỗi cạnh ở lớp trước của biểu tượng thích ứng. Kiểm tra hiển thị trong thông tin ứng dụng Android, màn chào và đăng nhập.
- [x] **Kiểm tra ứng dụng.** Đạt `pnpm typecheck`, `pnpm test:map`, xuất web và kịch bản Chrome 375 × 812. Kiểm tra riêng khi chặn nguồn chính với dữ liệu OpenFreeMap thực, khi tắt WebGL và khi hai nguồn lỗi rồi nguồn chính phục hồi.
- [x] **APK.** Gradle `assembleRelease` cho arm64-v8a, Android Lint bản release và `apksigner verify` đạt. Cài mới, mở trực tiếp, đăng nhập, tải nền, thu phóng, xem toàn tuyến, chạm ghim mở chi tiết Cầu Rồng và đặt lại ghim trong biểu mẫu sửa điểm. Không thấy lỗi ReactNativeJS, AndroidRuntime hay Chromium trong nhật ký tiến trình lúc kiểm tra. Không bật GPS hoặc cấp quyền mới.
- **Phạm vi.** APK 1.0.0 dùng khóa thử cục bộ và API HTTPS thử nghiệm qua USB. Đã gỡ APK thử và dừng máy chủ sau khi kiểm tra. Chưa kiểm tra khóa phát hành, API thật hay thiết bị khác. Trước khi phân phối, cần chạy lại các bước trên với bản ký chính thức và mạng phân giải được nguồn chính.
- **Tệp liên quan.** `app.json`, `assets/icon.png`, `scripts/with-android-icon.js`, `src/shared/TravelBanner.tsx`, `src/features/live-trip/map/map.html`, `metro.config.js`, `package.json`, `pnpm-lock.yaml`, `tests/live-trip/map-bridge.mjs`, `tests/e2e/auth.ts`, nhật ký này và bốn ảnh tại `docs/ui/map-icon/`.
