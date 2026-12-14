# TravelMate — PostgreSQL schema

Schema MVP cho PostgreSQL trên Neon. Migration khởi tạo nằm tại
[`backend/migrations/001_initial_schema.sql`](../backend/migrations/001_initial_schema.sql).
UUID do application tạo để client có thể tạo Trip/stop/expense offline trước
khi đồng bộ. SQLite trên thiết bị là cache/outbox riêng, không phải nguồn dữ
liệu chuẩn.

## Quan hệ

```mermaid
erDiagram
    USERS ||--o{ TRIP_MEMBERS : joins
    TRIPS ||--|{ TRIP_MEMBERS : contains
    TRIPS ||--o{ TRIP_INVITES : has
    TRIP_MEMBERS ||--o{ TRIP_INVITES : creates
    TRIPS ||--o{ ITINERARY_STOPS : schedules
    TRIP_MEMBERS ||--o{ ITINERARY_STOPS : creates
    TRIPS ||--o{ EXPENSES : records
    ITINERARY_STOPS o|--o{ EXPENSES : relates
    TRIP_MEMBERS ||--o{ EXPENSES : pays
    TRIP_MEMBERS ||--o{ EXPENSES : creates
    EXPENSES ||--|{ EXPENSE_ALLOCATIONS : splits_into
    TRIP_MEMBERS ||--o{ EXPENSE_ALLOCATIONS : owes
    TRIPS ||--o{ SYNC_CHANGES : tracks
```

`trips.owner_member_id` tham chiếu một membership thuộc chính Trip đó. Vai trò
API `owner` được suy ra từ con trỏ này; mọi membership còn lại trả về là
`member`. Constraint trigger trì hoãn tới cuối transaction để hỗ trợ tạo Trip
và membership owner trong cùng transaction, đồng thời đảm bảo owner luôn là
thành viên `active`.

## Bảng và ràng buộc chính

| Bảng | Dữ liệu | Khóa/ràng buộc đáng chú ý |
|---|---|---|
| `users` | Danh tính guest và tên hiển thị | UUID PK; tên sau trim dài 1–40 ký tự |
| `trips` | Chuyến đi, ngày, timezone, owner, version | UUID PK; `start_date <= end_date`; owner membership cùng Trip |
| `trip_members` | Thành viên và trạng thái rời/chưa rời | UUID PK; unique `(trip_id, user_id)`; trạng thái `active`/`inactive` khớp với `left_at` |
| `trip_invites` | Hash mã mời, người tạo, hạn dùng và thu hồi | Hash SHA-256 32 byte unique; chỉ dùng một lần; hạn dùng sau lúc tạo |
| `itinerary_stops` | Điểm dừng theo ngày/thứ tự | UUID PK; tọa độ phải đủ cặp và nằm trong range; thứ tự đang hoạt động unique theo `(trip_id, day_number, position)` |
| `expenses` | Khoản chi, người tạo/trả, số tiền và stop tùy chọn | UUID PK; số tiền VND nguyên dương; FK composite đảm bảo payer/creator/stop cùng Trip |
| `expense_allocations` | Phần chia cho từng thành viên | PK `(expense_id, member_id)`; số tiền không âm; FK composite giữ allocation trong cùng Trip; deferred trigger bắt tổng allocation bằng amount |
| `sync_changes` | Cursor tăng dần cho thay đổi Trip | Identity cursor; loại thao tác và entity được giới hạn; unique `(entity_type, entity_id, version)` |

`version` bắt đầu từ 1 và backend tăng trong cùng transaction với mỗi cập nhật
resource. Backend phải gửi `ETag`/`If-Match` và ghi `sync_changes` cùng
transaction với thay đổi dữ liệu để không phát cursor cho mutation thất bại.

## Tạo và cập nhật dữ liệu

- Tạo Trip và membership owner trong một transaction. Client-provided UUID
  được giữ nguyên; UUID đã tồn tại cho resource khác bị từ chối, không ghi đè.
- Mã mời chỉ lưu hash trong DB; plaintext chỉ trả một lần lúc tạo. Server kiểm
  tra owner, trạng thái, thời hạn và việc đã dùng khi nhận lời mời.
- `day_number` phải nằm trong khoảng ngày Trip; IANA timezone hợp lệ, thành
  viên còn active và lời mời chỉ dùng một lần được kiểm tra ở service layer.
- Reorder cập nhật `position` trong một transaction; do index vị trí unique
  kiểm tra ngay, backend dùng vùng position tạm trước khi ghi thứ tự cuối cùng.
- Expense và các allocation được ghi trong cùng transaction. Database trì
  hoãn kiểm tra tổng allocation tới commit để cho phép insert/update nhiều dòng
  nguyên tử. Backend sắp xếp thành viên theo UUID tăng dần, chia `amount / n`
  và phân mỗi đồng dư lần lượt cho các thành viên đầu tiên.
- Settlement tính các expense chưa xóa, kể cả lịch sử của membership inactive.
  Thành viên inactive không được dùng cho khoản chi mới.

## Xóa và lưu lịch sử

- Trip, stop và expense dùng `archived_at`/`deleted_at` làm soft-delete. Backend
  phát tombstone trong `sync_changes`; dữ liệu nghiệp vụ không bị xóa vật lý
  khi client gọi DELETE.
- Membership chuyển sang `inactive`, đặt `left_at`, giữ nguyên ID, expense và
  allocations lịch sử. Không tạo membership thứ hai cho cùng user trong một
  Trip; nếu được mời tham gia lại, service kích hoạt lại row cũ và tăng version.
- Các FK dùng `ON DELETE RESTRICT`; không hard-delete Trip, membership hoặc
  resource có lịch sử qua API. Quy trình retention/purge vật lý (nếu cần) phải
  là tác vụ quản trị riêng, có kiểm soát và không thuộc MVP.
- `time_zone` được xác thực là IANA timezone và `day_number` được đối chiếu
  với ngày Trip tại backend; PostgreSQL CHECK không kiểm tra membership đang
  active hoặc quan hệ ngày giữa hai bảng.

## Ngoài phạm vi migration MVP

`expo-sqlite` local schema, secure token storage, bảng refresh-token family,
idempotency response cache và bảng kết quả `clientMutationId` sẽ được bổ sung
theo nhu cầu khi triển khai backend/client. Không lưu access/refresh token hoặc
plaintext mã mời trong các bảng của migration này.
