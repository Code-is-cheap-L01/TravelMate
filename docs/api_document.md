# TravelMate — API Contract

> **Trạng thái:** hợp đồng API đề xuất cho MVP và các phần mở rộng đã nêu trong tài liệu sản phẩm. Backend framework, hosting, danh tính nhà cung cấp VietQR và một số chi tiết triển khai vẫn cần được chốt ở Phase 0 của `docs/plan.md`. Không xem tài liệu này là bằng chứng rằng các endpoint đã được triển khai.

## 1. Phạm vi và giao thức

- API giữa ứng dụng React Native và backend sử dụng **HTTPS + REST + JSON**, có version trong đường dẫn `/v1`.
- Cập nhật thời gian thực sử dụng **WebSocket bảo mật (`wss`)**; REST vẫn là nguồn dữ liệu chuẩn và dùng để đồng bộ lại sau khi mất kết nối.
- SQLite trên thiết bị được truy cập qua `expo-sqlite`; UI không gọi HTTP trực tiếp. Repository/sync layer chịu trách nhiệm đọc cache, gọi API và cập nhật trạng thái đồng bộ.
- Google Maps/deep link được mở từ app, không yêu cầu backend proxy. API thời tiết, checklist và trợ lý AI ở mục 11 chỉ triển khai khi được đưa vào phạm vi.
- API production chỉ dùng HTTPS. Không gửi token, thông tin ngân hàng hoặc dữ liệu chi phí qua URL/query string.

## 2. Quy ước chung

### Base URL và headers

```text
Production: https://{api-host}/v1
Development: https://{development-api-host}/v1
```

Mọi request/response JSON dùng UTF-8.

```http
Accept: application/json
Content-Type: application/json
Authorization: Bearer <access-token>
X-Request-Id: <client-generated-uuid>
Idempotency-Key: <client-generated-uuid>
```

`Authorization` không cần cho endpoint cấp guest token; các endpoint còn lại yêu cầu token hợp lệ. `X-Request-Id` được dùng để nối log request mà không đưa dữ liệu nhạy cảm vào log. `Idempotency-Key` bắt buộc cho endpoint tạo resource/mutation có thể retry; server phải trả cùng kết quả cho key đã xử lý trong phạm vi user và endpoint.

### Quy tắc dữ liệu

- ID: UUID dạng chuỗi.
- Thời gian: ISO 8601 UTC, ví dụ `2026-12-12T06:00:00Z`.
- Tiền: số nguyên VND, không dùng số thực/floating point.
- `version`: số nguyên tăng đơn điệu theo từng bản ghi do server cấp; client không tự tăng version.
- `createdAt`, `updatedAt`, `version` do server trả về; client không dùng đồng hồ thiết bị làm nguồn chuẩn cho xung đột.
- Client tạo UUID ổn định cho Trip/Stop/Expense mới ngay khi lưu local để mutation offline có thể tham chiếu lẫn nhau. Server giữ ID đó khi sync và từ chối nếu ID đã được dùng cho resource khác.
- Danh sách lớn dùng cursor: `?limit=50&cursor=<opaque-cursor>`. `limit` mặc định 50, tối đa 100. Response có `nextCursor` (hoặc `null`).
- Delete tạo tombstone để các client offline nhận được thay đổi xóa khi đồng bộ.

### Version và cập nhật đồng thời

GET trả về `ETag` tương ứng với `version`. Mọi PATCH/DELETE trực tiếp phải gửi `If-Match` với ETag nhận được. Sync mutation phải gửi `baseVersion`.

```http
If-Match: "7"
```

Nếu version đã thay đổi, server không ghi đè dữ liệu mà trả `409 VERSION_CONFLICT` cùng version mới nhất. Client tải bản mới và cho người dùng chọn tải lại hoặc áp dụng lại thay đổi.

### Quyền truy cập đề xuất

| Tài nguyên/thao tác | Quyền |
|---|---|
| Đọc Trip, thành viên, lịch trình, chi phí và quyết toán | Thành viên hiện tại của Trip |
| Sửa tên/ngày Trip, quản lý lời mời/thành viên, lưu trữ Trip | Owner/admin |
| Tạo và sắp xếp điểm dừng | Thành viên hiện tại |
| Sửa/xóa điểm dừng | Thành viên hiện tại; version check vẫn bắt buộc |
| Tạo chi phí | Thành viên hiện tại |
| Sửa/xóa chi phí | Người tạo khoản chi hoặc owner/admin |
| Thông tin tài khoản ngân hàng | Chủ tài khoản; người nhận tiền chỉ xem dữ liệu cần để thanh toán |
| Tham gia Trip bằng invite | Người có invite hợp lệ; server gán quyền `member` |

Đây là chính sách mặc định cho contract; cần được xác nhận ở Phase 0. Server kiểm tra quyền ở từng request, không dựa vào việc client ẩn nút UI.

### Phân trang mẫu

```json
{
  "items": [],
  "nextCursor": null
}
```

## 3. Xác thực và danh tính

MVP dùng access token dạng Bearer. Cơ chế phát hành/chữ ký token cần được chốt cùng backend. Guest token đại diện cho một danh tính người dùng ẩn danh; token không tự cấp quyền vào Trip nếu chưa được mời/tham gia.

### Cấp guest token

`POST /auth/guest`

Request:

```json
{
  "deviceId": "random-app-generated-uuid",
  "displayName": "An"
}
```

Response `201 Created`:

```json
{
  "accessToken": "<opaque-token>",
  "tokenType": "Bearer",
  "expiresAt": "2026-12-12T08:00:00Z",
  "user": {
    "id": "uuid",
    "displayName": "An",
    "isGuest": true
  }
}
```

### Refresh token

`POST /auth/refresh`

Request:

```json
{
  "refreshToken": "<opaque-refresh-token>"
}
```

Response `200 OK`:

```json
{
  "accessToken": "<opaque-token>",
  "refreshToken": "<opaque-refresh-token>",
  "tokenType": "Bearer",
  "expiresAt": "2026-12-12T08:00:00Z"
}
```

Refresh token phải được lưu an toàn trên thiết bị, không lưu trong SQLite thông thường và không ghi token vào log.

### Người dùng hiện tại

- `GET /me` — trả hồ sơ hiện tại.
- `PATCH /me` — chỉ cho phép sửa trường hồ sơ được hỗ trợ, ví dụ `displayName`; không cho sửa `id`, vai trò hoặc quyền thành viên.

Đăng nhập liên kết OAuth/social không thuộc MVP, trừ khi được quyết định khác ở Phase 0.

## 4. Chuyến đi và thành viên

### Chuyến đi

- `POST /trips` — tạo Trip; yêu cầu `Idempotency-Key`.
- `GET /trips?cursor=...` — danh sách Trip mà người dùng hiện tại là thành viên.
- `GET /trips/{tripId}` — chi tiết Trip.
- `PATCH /trips/{tripId}` — cập nhật trường được phép như `name`, `startDate`, `endDate`; yêu cầu `If-Match`.
- `DELETE /trips/{tripId}` — lưu trữ/soft-delete Trip; chỉ owner được phép.

Khi tạo Trip thành công, server tự tạo membership `owner` cho caller và trả `ownerMemberId`.

Request tạo:

```json
{
  "id": "uuid",
  "name": "Đà Lạt cuối tuần",
  "startDate": "2026-12-20",
  "endDate": "2026-12-22",
  "timeZone": "Asia/Ho_Chi_Minh"
}
```

Trip response:

```json
{
  "id": "uuid",
  "name": "Đà Lạt cuối tuần",
  "startDate": "2026-12-20",
  "endDate": "2026-12-22",
  "timeZone": "Asia/Ho_Chi_Minh",
  "ownerMemberId": "uuid",
  "version": 1,
  "createdAt": "2026-12-12T06:00:00Z",
  "updatedAt": "2026-12-12T06:00:00Z"
}
```

### Thành viên và lời mời

- `GET /trips/{tripId}/members` — danh sách thành viên mà caller có quyền xem.
- `POST /trips/{tripId}/invites` — owner/admin tạo mã mời; có thể giới hạn thời hạn và số lần dùng.
- `DELETE /trips/{tripId}/invites/{inviteId}` — owner/admin thu hồi lời mời.
- `POST /invites/accept` — người dùng hiện tại tham gia Trip; request yêu cầu `Idempotency-Key` và gửi `inviteCode` trong JSON body.
- `DELETE /trips/{tripId}/members/{memberId}` — owner/admin loại thành viên; yêu cầu `If-Match` nếu membership có version.
- `DELETE /trips/{tripId}/members/me` — thành viên hiện tại tự rời Trip.

Invite response:

```json
{
  "id": "uuid",
  "inviteCode": "<random-short-lived-code>",
  "expiresAt": "2026-12-13T06:00:00Z",
  "maxUses": 8
}
```

Request tham gia:

```json
{
  "inviteCode": "<random-short-lived-code>"
}
```

Mã mời là bearer secret: sinh đủ ngẫu nhiên, chỉ trả plaintext khi tạo, lưu dạng hash ở server, có thể thu hồi/hết hạn và không ghi vào log. Backend phải kiểm tra quyền trên từng Trip. Không cho guest xem dữ liệu chỉ vì biết ID của Trip.

Member response có `id`, `userId`, `displayName`, `role` (`owner`, `admin`, `member`), `joinedAt` và `version`. Không trả access token hoặc thông tin thiết bị trong danh sách thành viên.

## 5. Lịch trình và điểm dừng

### Endpoint

- `GET /trips/{tripId}/stops?day=1&cursor=...` — danh sách điểm dừng theo ngày, thứ tự ổn định.
- `POST /trips/{tripId}/stops` — tạo điểm dừng; yêu cầu `Idempotency-Key`.
- `GET /trips/{tripId}/stops/{stopId}` — lấy chi tiết.
- `PATCH /trips/{tripId}/stops/{stopId}` — sửa tên, ghi chú, ngày, lịch dự kiến, tọa độ hoặc trạng thái; yêu cầu `If-Match`.
- `DELETE /trips/{tripId}/stops/{stopId}` — xóa mềm; yêu cầu `If-Match`.
- `POST /trips/{tripId}/stops:reorder` — sắp xếp lại danh sách theo ngày; thao tác phải atomic và yêu cầu `Idempotency-Key`.

Tạo/cập nhật stop:

```json
{
  "id": "uuid",
  "day": 1,
  "name": "Hồ Xuân Hương",
  "note": "",
  "scheduledAt": "2026-12-20T08:30:00+07:00",
  "location": {
    "latitude": 11.9416,
    "longitude": 108.4383
  },
  "status": "planned"
}
```

Stop response có thêm `id`, `position`, `version`, `createdAt`, `updatedAt`. `status` nhận `planned`, `in_progress`, `completed`, `skipped`. `location` có thể `null`; nếu có, latitude trong [-90, 90], longitude trong [-180, 180].

Khi tạo stop, request phải có `id` UUID do client tạo; khi cập nhật, `id` lấy từ path và không được đổi. Các POST tạo Trip/Expense cũng dùng cùng quy tắc ID ổn định.

Reorder request:

```json
{
  "day": 1,
  "items": [
    { "stopId": "uuid-1", "position": 0, "baseVersion": 3 },
    { "stopId": "uuid-2", "position": 1, "baseVersion": 5 }
  ]
}
```

Server kiểm tra caller là thành viên có quyền sửa, mọi stop thuộc cùng Trip/ngày và không có ID trùng. Nếu version hoặc tập dữ liệu đã đổi, trả `409 VERSION_CONFLICT`; không áp dụng một phần.

## 6. Chi phí

### Endpoint

- `GET /trips/{tripId}/expenses?cursor=...` — danh sách khoản chi.
- `POST /trips/{tripId}/expenses` — tạo khoản chi; yêu cầu `Idempotency-Key`.
- `GET /trips/{tripId}/expenses/{expenseId}` — chi tiết khoản chi.
- `PATCH /trips/{tripId}/expenses/{expenseId}` — sửa khi caller có quyền; yêu cầu `If-Match`.
- `DELETE /trips/{tripId}/expenses/{expenseId}` — xóa mềm; yêu cầu `If-Match`.

Request tạo khoản chi:

```json
{
  "id": "uuid",
  "stopId": "uuid-or-null",
  "title": "Bữa sáng",
  "amountVnd": 240000,
  "payerMemberId": "uuid",
  "split": {
    "mode": "equal",
    "memberIds": ["uuid-a", "uuid-b", "uuid-c"]
  },
  "occurredAt": "2026-12-20T01:30:00Z"
}
```

Trong MVP, `mode` là `equal`; người dùng chọn danh sách thành viên được chia. Server kiểm tra các thành viên thuộc Trip, tạo `allocations` và chia VND nguyên: phần dư được phân bổ mỗi người thêm 1 VND theo thứ tự `memberId` tăng dần. Payer được phép khác danh sách người chia. Nếu client gửi `stopId`, stop phải thuộc cùng Trip.

Response `201 Created`:

```json
{
  "id": "uuid",
  "tripId": "uuid",
  "stopId": null,
  "title": "Bữa sáng",
  "amountVnd": 240000,
  "payerMemberId": "uuid",
  "allocations": [
    { "memberId": "uuid-a", "amountVnd": 80000 },
    { "memberId": "uuid-b", "amountVnd": 80000 },
    { "memberId": "uuid-c", "amountVnd": 80000 }
  ],
  "occurredAt": "2026-12-20T01:30:00Z",
  "version": 1,
  "createdAt": "2026-12-20T01:31:00Z",
  "updatedAt": "2026-12-20T01:31:00Z"
}
```

Invariant: `amountVnd > 0`, `sum(allocations.amountVnd) == amountVnd`, allocations không âm và chỉ tham chiếu thành viên đang thuộc Trip. Việc rời Trip không xóa lịch sử khoản chi; chính sách chỉnh sửa/hủy thành viên đã rời phải được chốt và kiểm tra phía server.

## 7. Số dư, quyết toán và VietQR

- `GET /trips/{tripId}/settlement` — tính số dư hiện tại từ các khoản chi hợp lệ.
- `POST /trips/{tripId}/settlement/qr` — tạo payload QR cho một giao dịch đề xuất; yêu cầu `Idempotency-Key` nếu kết quả được lưu.

Settlement response:

```json
{
  "tripId": "uuid",
  "currency": "VND",
  "balances": [
    { "memberId": "uuid-a", "netBalanceVnd": -80000 },
    { "memberId": "uuid-b", "netBalanceVnd": 80000 }
  ],
  "transfers": [
    {
      "id": "uuid",
      "fromMemberId": "uuid-a",
      "toMemberId": "uuid-b",
      "amountVnd": 80000,
      "description": "TravelMate trip ABC"
    }
  ],
  "calculatedAt": "2026-12-22T06:00:00Z"
}
```

Quy ước: `netBalanceVnd = tổng đã trả − tổng phần được phân bổ`; số âm là người cần trả, số dương là người được nhận. Server dùng một thuật toán xác định để giảm số giao dịch; API không cam kết tối ưu toàn cục nếu thuật toán không đảm bảo điều đó. Tổng balance phải bằng 0; tổng tiền gửi và nhận trong transfers phải cân bằng.

Thông tin tài khoản nhận tiền:

- `PUT /me/payment-account` — tự nguyện lưu/cập nhật ngân hàng, số tài khoản và tên chủ tài khoản.
- `GET /me/payment-account` — lấy thông tin tài khoản của chính người dùng.
- `GET /trips/{tripId}/members/{memberId}/payment-account` — chỉ thành viên có giao dịch trả cho người nhận đó mới được xem dữ liệu tối thiểu cần thiết.
- `DELETE /me/payment-account` — xóa thông tin tài khoản đã lưu.

Request `PUT /me/payment-account`:

```json
{
  "bankCode": "bank-code",
  "accountNumber": "123456789",
  "accountName": "NGUYEN VAN A",
  "consentToShareForTripSettlement": true
}
```

Server chỉ lưu sau khi có consent; `accountNumber` chỉ được trả về cho người đang cần thanh toán cho member đó, còn các API danh sách mặc định phải che số tài khoản.

Thông tin tài khoản phải được bảo vệ khi lưu và truyền, không đưa vào log, analytics hoặc realtime events. Chỉ thực hiện phần lưu trữ sau khi chốt cơ sở xử lý và thông báo cho người dùng.

Tạo QR request:

```json
{
  "transferId": "uuid",
  "recipientMemberId": "uuid",
  "amountVnd": 80000,
  "description": "TravelMate trip ABC"
}
```

Server xác minh `transferId`, người nhận, số tiền và quyền truy cập; không tin số tiền do client tự gửi nếu không khớp settlement. Response:

```json
{
  "provider": "vietqr",
  "qrPayload": "<provider-compatible-payload>",
  "recipientName": "Tên chủ tài khoản",
  "bankName": "Tên ngân hàng",
  "accountNumberMasked": "****1234",
  "amountVnd": 80000,
  "description": "TravelMate trip ABC",
  "expiresAt": "2026-12-22T06:10:00Z",
  "paymentStatus": "unknown"
}
```

Format/provider VietQR cần được xác nhận trước triển khai. QR chỉ khởi tạo thao tác chuyển khoản; `paymentStatus` không được đổi sang paid nếu không có cơ chế đối soát đáng tin cậy.

## 8. Đồng bộ offline

### Gửi mutation

`POST /sync` nhận batch có giới hạn 50 mutations. Client gửi mutation theo thứ tự phụ thuộc; mỗi mutation có ID duy nhất và `baseVersion` cho update/delete.

```json
{
  "deviceId": "uuid",
  "mutations": [
    {
      "clientMutationId": "uuid",
      "entityType": "expense",
      "entityId": "uuid",
      "operation": "create",
      "baseVersion": null,
      "dependsOn": [],
      "payload": {
        "tripId": "uuid",
        "title": "Bữa sáng",
        "amountVnd": 240000,
        "payerMemberId": "uuid",
        "split": {
          "mode": "equal",
          "memberIds": ["uuid-a", "uuid-b", "uuid-c"]
        }
      }
    }
  ]
}
```

`entityType` MVP: `trip`, `itineraryStop`, `expense`. Thành viên/lời mời chỉ được thay đổi online qua endpoint tương ứng. `operation`: `create`, `update`, `delete`. Server chỉ chấp nhận field và thao tác đã định nghĩa trong API; không áp dụng payload tùy ý.

`dependsOn` chứa `clientMutationId` của mutation tiên quyết trong cùng outbox, ví dụ tạo Trip trước khi tạo Stop. Nếu dependency bị conflict/rejected, server không áp dụng mutation phụ thuộc mà trả `rejected` kèm mã `DEPENDENCY_NOT_APPLIED`.

Response `200 OK`:

```json
{
  "results": [
    {
      "clientMutationId": "uuid",
      "status": "applied",
      "entityId": "uuid",
      "version": 1,
      "serverUpdatedAt": "2026-12-20T01:31:00Z"
    }
  ],
  "changesCursor": "opaque-cursor"
}
```

Mỗi result có `status`: `applied`, `duplicate`, `conflict`, `rejected`. `duplicate` trả kết quả mutation đầu tiên; không tạo thay đổi lần nữa. `conflict` kèm `currentEntity` tối thiểu để client hiển thị lựa chọn giải quyết. `rejected` kèm mã lỗi và field lỗi nếu có. Kết quả được trả riêng cho từng mutation; lỗi một mutation không được biến thành thành công giả cho mutation đó.

Server lưu kết quả theo `(userId, clientMutationId)` đủ lâu để retry an toàn. Client chỉ xóa mutation khỏi outbox sau khi nhận `applied` hoặc `duplicate`; xung đột/lỗi cần được giữ lại cho đến khi được giải quyết.

### Kéo thay đổi từ server

`GET /sync/changes?cursor=<opaque-cursor>&limit=100`

Response:

```json
{
  "changes": [
    {
      "cursor": "opaque-cursor",
      "entityType": "itineraryStop",
      "entityId": "uuid",
      "operation": "upsert",
      "version": 4,
      "updatedAt": "2026-12-20T02:00:00Z",
      "entity": {}
    }
  ],
  "nextCursor": "opaque-cursor",
  "hasMore": false
}
```

`operation` là `upsert` hoặc `delete`. Cursor là opaque, gắn với quyền của user; client không tự tạo hoặc sửa cursor. Nếu cursor hết hạn, server trả `410 CURSOR_EXPIRED`; client tải lại snapshot có quyền truy cập rồi tạo cursor mới.

### Tải snapshot ban đầu hoặc khôi phục cursor hết hạn

`GET /sync/snapshot` trả toàn bộ dữ liệu hiện tại mà user có quyền truy cập (Trip, members, stops, expenses) cùng `changesCursor` nhất quán tại thời điểm snapshot. Snapshot có giới hạn theo quy mô MVP; nếu dữ liệu cần phân trang, server trả `snapshotId` và `nextCursor`; client lấy trang sau bằng `GET /sync/snapshot/{snapshotId}?cursor=...`. Mọi trang phải thuộc cùng snapshot. Sau khi hoàn tất snapshot, client dùng `changesCursor` với `/sync/changes` để nhận các thay đổi phát sinh trong lúc tải.

Response mẫu:

```json
{
  "snapshotId": "uuid",
  "trips": [],
  "members": [],
  "stops": [],
  "expenses": [],
  "changesCursor": "opaque-cursor",
  "nextCursor": null
}
```

## 9. Realtime WebSocket

### Kết nối và subscription

- Client lấy ticket ngắn hạn: `POST /realtime-ticket`; response gồm `ticket` dùng một lần và `expiresAt`.
- Kết nối `wss://{api-host}/v1/realtime` không có token trong URL. Message đầu tiên phải xác thực ticket:

```json
{
  "type": "authenticate",
  "ticket": "<short-lived-single-use-ticket>"
}
```

- Server trả `{"type":"authenticated"}` khi ticket hợp lệ; không nhận subscription trước khi xác thực. Ticket không được ghi vào log và không thay thế quyền kiểm tra trên từng Trip.
- Sau khi xác thực, client gửi:

```json
{
  "type": "subscribe",
  "tripId": "uuid",
  "afterCursor": "opaque-cursor"
}
```

- Rời Trip: `{"type":"unsubscribe","tripId":"uuid"}`.
- Server chỉ subscribe nếu user hiện còn quyền đọc Trip. Khi membership bị thu hồi, server gửi `access_revoked` và đóng subscription.

### Event server → client

```json
{
  "type": "entity_changed",
  "eventId": "uuid",
  "tripId": "uuid",
  "cursor": "opaque-cursor",
  "entityType": "itineraryStop",
  "entityId": "uuid",
  "operation": "upsert",
  "version": 4,
  "updatedAt": "2026-12-20T02:00:00Z"
}
```

Event chỉ là thông báo có thay đổi; client lấy dữ liệu mới từ REST hoặc `/sync/changes`, không dùng payload event làm nguồn chuẩn. Server không gửi access token, invite code hoặc thông tin tài khoản/payment payload qua event.

Client deduplicate theo `eventId`/cursor. Khi mất kết nối hoặc phát hiện cursor bị nhảy, client reconnect và gọi `/sync/changes`; realtime không thay thế pull sync. Heartbeat: server gửi `ping`, client trả `pong`; client reconnect với backoff tăng dần và jitter.

## 10. Lỗi, validation và status codes

Mọi lỗi dùng cùng cấu trúc:

```json
{
  "error": {
    "code": "VERSION_CONFLICT",
    "message": "Bản ghi đã được cập nhật trên thiết bị khác.",
    "fields": {},
    "requestId": "uuid",
    "currentVersion": 8
  }
}
```

Mã HTTP chính:

- `400 BAD_REQUEST` — JSON không hợp lệ hoặc tham số sai.
- `401 UNAUTHENTICATED` — token thiếu/hết hạn/không hợp lệ.
- `403 FORBIDDEN` — không đủ quyền cho thao tác.
- `404 NOT_FOUND` — resource không tồn tại hoặc không thể hiện cho caller.
- `409 VERSION_CONFLICT` — version cũ; dữ liệu không bị ghi đè.
- `410 CURSOR_EXPIRED` — cursor sync không còn dùng được.
- `422 VALIDATION_ERROR` — field hợp lệ về cú pháp nhưng vi phạm quy tắc nghiệp vụ.
- `429 RATE_LIMITED` — vượt giới hạn; có thể có `Retry-After`.
- `500 INTERNAL_ERROR`, `503 SERVICE_UNAVAILABLE` — lỗi server/dịch vụ tạm thời.

Client retry `429`, `503` và lỗi mạng theo exponential backoff có jitter; không tự retry lỗi `400`, `403`, `409` hoặc `422` nếu chưa xử lý nguyên nhân. Mọi lỗi được hiển thị hoặc lưu trạng thái để người dùng biết, không im lặng loại mutation khỏi outbox.

## 11. Phần mở rộng sau MVP

Các endpoint dưới đây là hợp đồng định hướng, chưa thuộc MVP. Cần xác nhận dữ liệu, nhà cung cấp ngoài, quyền riêng tư và yêu cầu sản phẩm trước khi triển khai.

### Packing checklist

- `GET /trips/{tripId}/packing-items`
- `POST /trips/{tripId}/packing-items`
- `PATCH /trips/{tripId}/packing-items/{itemId}`
- `DELETE /trips/{tripId}/packing-items/{itemId}`

Item dự kiến gồm `name`, `category` (`personal`/`shared`), `assignedMemberId`, `isDone`, `version`, timestamp. Thao tác cập nhật tuân theo cùng auth/version/offline rules.

### Thời tiết

- `GET /trips/{tripId}/weather?date=YYYY-MM-DD`

Backend lấy dữ liệu từ nhà cung cấp đã chọn và trả dữ liệu cache có `source`, `fetchedAt`, `expiresAt`; lỗi provider không được làm hỏng lịch trình. Chưa cho phép tự động đổi thứ tự itinerary.

### Trợ lý hành trình

- `POST /trips/{tripId}/assistant/suggestions`

Request phải nêu câu hỏi, ngày và các ràng buộc được người dùng chọn; chỉ gửi dữ liệu tối thiểu cần thiết. Response trả danh sách gợi ý có lý do và nguồn tham khảo nếu có. Không tự sửa lịch trình hoặc gửi vị trí nhạy cảm tới model bên ngoài nếu chưa có thông báo/đồng ý.

## 12. Bảo mật, quyền riêng tư và vận hành

- Server xác thực quyền Trip cho mọi resource và mọi mutation; UUID khó đoán không phải biện pháp phân quyền.
- Rate limit đăng nhập/guest, tạo lời mời, nhận lời mời, sync và tạo QR.
- Validate độ dài chuỗi, enum, ngày/giờ, tọa độ, số tiền, kích thước batch và membership phía server.
- Không ghi access/refresh token, invite code plaintext, số tài khoản đầy đủ, QR payload hoặc nội dung chi tiêu vào log.
- Secrets chỉ tồn tại ở backend/CI secret store. Giá trị cấu hình public ở app không được coi là bí mật.
- Dùng dữ liệu giả trong test/CI; không commit tài khoản thật, key hoặc signing credentials.
- Quy định retention và xóa dữ liệu tài khoản/Trip trước khi mở rộng ra người dùng thật.

## 13. Tiêu chí nghiệm thu API MVP

- [ ] Tất cả endpoint MVP có API contract và ví dụ request/response/lỗi; OpenAPI spec nên được tạo từ contract này khi backend stack được chốt.
- [ ] Có tests cho auth, quyền truy cập Trip, validation, version conflict và idempotency.
- [ ] Batch sync retry không tạo dữ liệu trùng; xung đột không ghi đè âm thầm; pull cursor không bỏ sót tombstone.
- [ ] Realtime chỉ báo thay đổi cho thành viên có quyền; reconnect/pull sync khôi phục được thay đổi bị lỡ.
- [ ] Expense allocation và settlement thỏa các invariant số tiền nêu ở mục 6–7.
- [ ] Không có secrets hoặc dữ liệu thanh toán nhạy cảm trong log/test fixtures/repository.
