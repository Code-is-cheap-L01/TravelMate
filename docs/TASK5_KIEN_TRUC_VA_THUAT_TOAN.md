# Tài Liệu Kỹ Thuật Task 5 — Offline-First, Ghi Chi Phí Nhanh & Quyết Toán VietQR

## 1. Mục tiêu

Đảm bảo ứng dụng TravelMate vẫn hoạt động mượt mà khi đi du lịch bị mất sóng 4G, cho phép ghi nhận chi phí gắn với lịch trình trong thời gian **≤ 10 giây**, tối ưu công nợ cuối chuyến và tạo mã **VietQR động** thanh toán trực tiếp trên máy.

---

## 2. Kiến trúc Offline-First & Optimistic UI

### Sơ đồ luồng dữ liệu

```text
Người dùng bấm "Lưu" (kể cả khi mất sóng 4G)
          │
          ├──► (1) Optimistic UI: cập nhật ngay màn hình & số dư (< 100ms)
          │
          ▼
  [SQLite Local DB (expo-sqlite)]
    - activities, members, expenses, expense_splits
    - sync_queue (lưu bền vững qua lần tắt/mở app)
          │
          ▼ (Khi NetInfo báo có mạng trở lại)
  [Background Sync Queue (syncQueueCore.js)]
    - Gửi lần lượt từng mutation kèm mutationId (Idempotency)
    - Lỗi mạng / 5xx: retry theo Exponential Backoff (1s → 2s → 4s → ... → 60s)
    - Lỗi 409 (xung đột): giữ trạng thái conflict cho người dùng chọn xử lý
    - Thành công: đánh dấu synced, cập nhật nhãn trên UI
          │
          ▼
  [Server API / Mock Server Adapter]
```

### Giải thích ngắn gọn 3 khái niệm chính

- **Local Database (`expo-sqlite`):** Lưu toàn bộ lịch trình, thành viên, chi phí và hàng đợi đồng bộ ngay trong bộ nhớ điện thoại. Mất mạng hay tắt app mở lại đều không mất dữ liệu.
- **Optimistic UI:** Giao diện cập nhật **ngay lập tức** như thể đã lưu xong, không bắt người dùng chờ quay vòng loading. Sau đó hệ thống mới âm thầm đẩy lên server ở phía sau.
- **Background Sync Queue:** Hàng đợi ghi lại mọi thao tác thay đổi chưa gửi được lên server. Có 3 cơ chế bảo vệ:
  1. **Chống trùng (Idempotency):** Mỗi thao tác có một `mutationId` riêng. Nếu mạng lag gửi lặp 2 lần, server nhận ra cùng ID và không tạo khoản chi trùng.
  2. **Exponential Backoff:** Gặp lỗi 503/mất mạng thì nghỉ tăng dần `1s → 2s → 4s → 8s → ...` (tối đa `60s`) thay vì spam liên tục làm nóng máy/tốn pin.
  3. **Xử lý xung đột rõ ràng (409):** Nếu bị xung đột phiên bản, giữ lại bản ghi trong hàng đợi để người dùng chọn _Bỏ (giữ server)_ hoặc _Áp dụng lại_, tuyệt đối không tự ghi đè làm mất dữ liệu.

---

## 3. Luồng ghi chi phí ngữ cảnh (≤ 10 giây)

Khi người dùng bấm **`+ Ghi chi`** hoặc **`Xong & Ghi chi`** trên một hoạt động ở tab **Lịch trình**:

1. Bottom Sheet tự gắn `activityId` của điểm dừng đó.
2. Tự động **điền sẵn tên khoản chi** bằng tên địa điểm (ví dụ: _Cơm niêu Thuận Kiều_).
3. Tự động **chọn mặc định toàn bộ thành viên** đang tham gia (ai vắng thì bấm 1 chạm bỏ chọn).
4. Cung cấp nút chọn nhanh mệnh giá (`50k`, `100k`, `200k`, `500k`, `+50k`) và đồng hồ đo thời gian thực từ lúc mở popup đến lúc bấm **Lưu**.
5. Quy tắc chia đều số nguyên VND (`splitEquallyVnd`):
   - `base = floor(amountVnd / n)`, `remainder = amountVnd % n`.
   - Các thành viên có `memberId` đầu tiên theo thứ tự tăng dần nhận `base + 1đ` → **tổng tiền chia luôn khớp 100% số tiền hóa đơn**.

---

## 4. Thuật toán quyết toán công nợ (Greedy Debt Settlement)

### Công thức số dư ròng

Với mỗi thành viên $i$:

$$\text{Net Balance}_i = \text{Tổng tiền đã trả}_i - \text{Tổng tiền phần được chia}_i$$

- `Net Balance > 0`: **Chủ nợ** (được nhận tiền về).
- `Net Balance < 0`: **Con nợ** (cần chuyển tiền đi).
- **Bất biến (Invariant):** $\sum \text{Net Balance}_i = 0$.
- Thành viên đã rời nhóm (`isActive = false`) vẫn được giữ lịch sử để không làm sai lệch nợ chung.

### Cách thuật toán hoạt động

1. Tách thành 2 danh sách: `creditors` (chủ nợ, dư > 0) và `debtors` (con nợ, nợ = |dư| > 0).
2. Mỗi vòng lặp:
   - Sắp xếp `creditors` giảm dần theo số được nhận (bằng nhau thì theo `memberId` tăng dần để kết quả luôn cố định).
   - Sắp xếp `debtors` giảm dần theo số phải trả (bằng nhau thì theo `memberId` tăng dần).
   - Ghép người nợ nhiều nhất với người được nhận nhiều nhất, tạo 1 giao dịch có số tiền `min(|nợ|, được_nhận)`.
   - Trừ số dư của cả hai; bên nào về `0` thì loại khỏi danh sách.
3. Dừng khi cả 2 danh sách rỗng.

### Ví dụ minh họa (chuyến Đà Lạt mẫu)

- 4 người: An, Bình, Chi, Dũng.
- 3 hóa đơn:
  - An trả `200.000đ` chia 4 → mỗi người chịu `50.000đ`.
  - Bình trả `160.000đ` chia 4 → mỗi người chịu `40.000đ`.
  - Chi trả `480.000đ` chia 4 → mỗi người chịu `120.000đ`.
- Tổng mỗi người phải chịu: `50k + 40k + 120k = 210.000đ`.
- Số dư ròng:
  - An: `200k - 210k = -10.000đ`
  - Bình: `160k - 210k = -50.000đ`
  - Chi: `480k - 210k = +270.000đ`
  - Dũng: `0 - 210k = -210.000đ`
  - Tổng kiểm tra: `-10k - 50k + 270k - 210k = 0đ`.
- Giao dịch thô trước bù trừ: `9` cặp nợ chéo.
- Giao dịch sau thuật toán Greedy (`3` giao dịch):
  1. Dũng → Chi: `210.000đ`
  2. Bình → Chi: `50.000đ`
  3. An → Chi: `10.000đ`

### Độ phức tạp & giới hạn

- Độ phức tạp: mỗi bước loại bỏ ít nhất 1 thành viên nên tối đa $N - 1$ bước. Thời gian $O(N^2 \log N)$, không gian $O(N)$ — rất nhanh với nhóm du lịch thực tế (3–20 người).
- Ghi chú trung thực: Greedy giảm rất mạnh số giao dịch và đảm bảo ổn định, nhưng trong một vài bộ số hiếm không cam kết luôn đạt số giao dịch tối thiểu toàn cục như bài toán NP-hard tổng quát.

---

## 5. Mã VietQR động Offline (EMVCo / NAPAS 247)

- Toàn bộ chuỗi QR được sinh **trực tiếp trên thiết bị** (`src/features/expenses/vietqr/vietqr.js`) và vẽ bằng ma trận QR thuần JS (`src/features/expenses/vietqr/qrMatrix.js`), **không phụ thuộc Internet hay API bên thứ ba**.
- Cấu trúc các trường TLV chính:
  - `00`: `01` (Payload Format Indicator)
  - `01`: `12` (Dynamic QR — kèm sẵn số tiền)
  - `38`: NAPAS AID `A000000727`, mã BIN 6 số + STK người nhận, dịch vụ `QRIBFTTA`
  - `53`: `704` (VND)
  - `54`: Số tiền nguyên VND
  - `58`: `VN`
  - `62` (`08`): Nội dung chuyển khoản đã bỏ dấu tiếng Việt, viết hoa, tối đa 25 ký tự
  - `63`: Mã kiểm tra **CRC-16/CCITT-FALSE** (`poly=0x1021`, `init=0xFFFF`).

---

## 6. Kiểm thử tự động (Automated Tests)

Chạy trực tiếp bằng Node.js built-in test runner (`node --test`), không cần cài thêm Jest:

```bash
node --test tests/expenses/*.test.js
```

Gồm 3 bộ test:

- `tests/expenses/debtSettlement.test.js`: chia tiền có dư, bất biến tổng = 0, chuỗi vòng tròn triệt tiêu, người trả không tham gia chia, thành viên rời nhóm.
- `tests/expenses/syncQueue.test.js`: hàng đợi offline, auto flush online, idempotency chống trùng, backoff retry 503, xử lý xung đột 409, khôi phục sau restart.
- `tests/expenses/vietqr.test.js`: vector CRC16 chuẩn `"123456789" -> "29B1"`, cấu trúc TLV VietQR, bỏ dấu tiếng Việt, kiểm tra ma trận QR.

---

## 7. Ảnh chụp màn hình thực tế

1. **Tab Lịch trình (Online)**
   ![Tab Lịch trình online](../assets/screenshots/expenses/01_lich_trinh_online.png)

2. **Popup Ghi chi phí nhanh (≤ 10s)**
   ![Popup Ghi chi phí nhanh](../assets/screenshots/expenses/02_ghi_chi_nhanh.png)

3. **Chế độ Offline & hàng đợi chờ gửi**
   ![Chế độ Offline và hàng đợi](../assets/screenshots/expenses/03_offline_hang_doi.png)

4. **Tab Chi phí & Nợ (bù trừ Greedy)**
   ![Tab Chi phí và Nợ](../assets/screenshots/expenses/04_chi_phi_va_no.png)

5. **Popup Mã VietQR động (Offline-ready)**
   ![Popup Mã VietQR động offline](../assets/screenshots/expenses/05_vietqr_offline.png)

6. **Tab Đồng bộ**
   - **Lỗi server 503 (Exponential Backoff Retry)**
     ![Đồng bộ lỗi 503](../assets/screenshots/expenses/06a_dong_bo_loi_503.png)
   - **Xung đột phiên bản 409**
     ![Đồng bộ xung đột 409](../assets/screenshots/expenses/06b_dong_bo_xung_dot_409.png)
   - **Hoàn tất đồng bộ**
     ![Đồng bộ hoàn tất](../assets/screenshots/expenses/06c_dong_bo_xong.png)

7. **Terminal chạy automated tests (`node --test tests/expenses/*.test.js` — pass 16, fail 0)**
   ![Unit test pass 16/16](../assets/screenshots/expenses/07_unit_test_pass.png)
