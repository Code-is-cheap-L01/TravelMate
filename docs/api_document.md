# TravelMate — API Contract

> **Trạng thái:** contract MVP đã chốt: HTTPS REST/JSON `/v1`, WebSocket bảo mật, guest token, quyền owner/member, version conflict và chia đều VND. Backend dùng Node.js 24 LTS + TypeScript + Express trên Render, PostgreSQL trên Neon; đây là kế hoạch, không phải bằng chứng rằng các endpoint đã được triển khai. VietQR và thông tin tài khoản ngân hàng là phần mở rộng ngoài MVP.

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

`Authorization` không cần cho guest, register, login và refresh. Các endpoint tài khoản khác yêu cầu token hợp lệ. `X-Request-Id` được dùng để nối log request mà không đưa dữ liệu nhạy cảm vào log. `Idempotency-Key` bắt buộc cho các mutation tài nguyên ngoài register, login, logout và upgrade (`POST`, `PATCH`, `DELETE`); `GET` không cần key. Riêng `POST /sync` dùng `clientMutationId` cho từng mutation; `POST /realtime-ticket` không thay đổi tài nguyên nên chỉ cần ticket mới khi retry.

### Mã thành công và tính lặp an toàn

- `GET` trả `200 OK`; tạo resource trả `201 Created`; cập nhật trả `200 OK`; xóa mềm/xóa thành viên trả `204 No Content`.
- Cùng `Idempotency-Key`, user, method, endpoint và payload trả lại đúng status/body ban đầu, không chạy mutation lần nữa. Dùng lại key với payload khác trả `409 IDEMPOTENCY_KEY_REUSED`.
- Dùng client UUID đã thuộc resource khác trả `409 ID_ALREADY_EXISTS`; server không ghi đè resource hiện có.
- Kết quả idempotency được giữ trong suốt thời gian Trip còn tồn tại (Trip chỉ soft-delete trong MVP). `/sync` áp dụng cùng quy tắc theo `(userId, clientMutationId)`.
- `/auth/guest` và `/auth/refresh` cũng cần `Idempotency-Key`; response chứa token được lưu tạm dạng mã hóa để retry cùng key trả lại đúng response. Token không được lưu plaintext trong bảng idempotency hoặc ghi vào log.
- Thiếu `If-Match` ở request cập nhật/xóa cần version trả `428 PRECONDITION_REQUIRED`; version cũ trả `409 VERSION_CONFLICT`.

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

GET trả về `ETag` tương ứng với `version`. Mọi PATCH/DELETE trực tiếp phải gửi `If-Match` với ETag nhận được. Sync mutation update/delete phải gửi `baseVersion`; create dùng `baseVersion: null`.

```http
If-Match: "7"
```

Nếu version đã thay đổi, server không ghi đè dữ liệu mà trả `409 VERSION_CONFLICT` kèm entity/version mới nhất. Client giữ mutation trong outbox, tải bản mới và cho người dùng bỏ thay đổi cũ hoặc áp dụng lại thủ công trên version mới. Không tự merge hoặc gửi lại mutation cũ với version mới. Mutation phụ thuộc vào mutation đang conflict/rejected cũng bị giữ lại và không được gửi cho tới khi người dùng giải quyết nguyên nhân.

### Quyền truy cập

| Tài nguyên/thao tác | Quyền |
|---|---|
| Đọc Trip, thành viên, lịch trình, chi phí và quyết toán | Thành viên hiện tại của Trip |
| Sửa tên/ngày Trip, quản lý lời mời/thành viên, lưu trữ Trip | Owner |
| Tạo và sắp xếp điểm dừng | Thành viên hiện tại |
| Sửa/xóa điểm dừng | Thành viên hiện tại; version check vẫn bắt buộc |
| Tạo chi phí | Thành viên hiện tại |
| Sửa/xóa chi phí | Người tạo khoản chi |
| Thông tin tài khoản ngân hàng | Chủ tài khoản; người nhận tiền chỉ xem dữ liệu cần để thanh toán |
| Tham gia Trip bằng invite | Người có invite hợp lệ; server gán quyền `member` |

Server kiểm tra quyền ở từng request, không dựa vào việc client ẩn nút UI. MVP chỉ có vai trò `owner` và `member`; owner chuyển quyền sở hữu trước khi rời Trip.

### Phân trang mẫu

```json
{
  "items": [],
  "nextCursor": null
}
```

## 3. Xác thực và danh tính

MVP dùng access/refresh token opaque dạng Bearer cho tài khoản email và guest; không có OAuth/social login. Access token hết hạn sau 15 phút; refresh token hết hạn sau 30 ngày và được rotate mỗi lần sử dụng. Token không tự cấp quyền vào Trip nếu chưa được mời/tham gia. Server chỉ lưu hash token; client lưu access/refresh token bằng `expo-secure-store`, không lưu trong SQLite thông thường.
Token phải chứa tối thiểu 256 bit entropy từ nguồn mật mã an toàn. Refresh request cần `Idempotency-Key`; cùng key trả lại cùng cặp token đã rotate, không rotate lần nữa. Nếu refresh token cũ được dùng lại với key khác, server thu hồi token family. Response cache cho auth được mã hóa ở server và xóa khi refresh token hết hạn.

Token sai/hết hạn trả `401 UNAUTHENTICATED`; refresh token đã rotate bị dùng lại với key khác trả `401 REFRESH_TOKEN_REUSE` và thu hồi token family. Guest endpoint rate limit theo IP và `deviceId`; `deviceId` không được dùng làm quyền truy cập.

### Cấp guest token

| API tài khoản | Dữ liệu | Kết quả |
| --- | --- | --- |
| `POST /auth/register` | email, password, displayName, deviceId UUID | 201, phiên mới |
| `POST /auth/login` | email, password, deviceId UUID | 200, phiên mới |
| `POST /auth/upgrade` | Bearer guest và dữ liệu như register | 201, phiên mới cùng userId, thu hồi phiên khách |
| `POST /auth/logout` | Bearer | 204, thu hồi nhóm token của phiên hiện tại |

Các endpoint trên không dùng cache idempotency. Email được chuẩn hóa về chữ thường. Mật khẩu được lưu dưới dạng hash scrypt có salt riêng trong bảng account_credentials. Đăng ký trùng email trả 409. Đăng nhập sai trả 401. Chưa có OTP hoặc khôi phục mật khẩu.

`POST /auth/guest`

Yêu cầu `Idempotency-Key` để retry tạo guest session an toàn.

Request:

```json
{
  "deviceId": "random-app-generated-uuid",
  "displayName": "An"
}
```

`deviceId` là UUID ổn định do app tạo, chỉ dùng nhận diện bản cài đặt, không phải bằng chứng xác thực. `displayName` dài 1–40 ký tự sau khi trim.

Response `201 Created`:

```json
{
  "accessToken": "<opaque-token>",
  "refreshToken": "<opaque-refresh-token>",
  "tokenType": "Bearer",
  "expiresAt": "2026-12-12T06:15:00Z",
  "refreshExpiresAt": "2027-01-11T06:00:00Z",
  "user": {
    "id": "uuid",
    "displayName": "An",
    "isGuest": true
  }
}
```

### Refresh token

`POST /auth/refresh`

Yêu cầu `Idempotency-Key` để retry refresh sau khi mất response.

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
  "expiresAt": "2026-12-12T06:15:00Z",
  "refreshExpiresAt": "2027-01-11T06:00:00Z"
}
```

Refresh token mới vô hiệu hóa refresh token cũ. Nếu token đã rotate bị dùng lại với key khác, server thu hồi token family và yêu cầu tạo guest session mới. Token phải được lưu an toàn trên thiết bị, không lưu trong SQLite thông thường và không ghi token vào log. Nếu người dùng xóa dữ liệu app/mất token, danh tính guest không thể khôi phục trong MVP.

### Người dùng hiện tại

- `GET /me` — trả hồ sơ hiện tại.
- `PATCH /me` — chỉ cho phép sửa trường hồ sơ được hỗ trợ, ví dụ `displayName`; không cho sửa `id`, vai trò hoặc quyền thành viên.

`GET /me` trả `{ "id": "uuid", "displayName": "An", "isGuest": true, "createdAt": "..." }`. `PATCH /me` nhận `{ "displayName": "An mới" }` và trả hồ sơ đầy đủ với `200 OK`; tên sau trim phải dài 1–40 ký tự, không nhận field khác (`422 VALIDATION_ERROR`).

Đăng nhập liên kết OAuth/social không thuộc MVP.

## 4. Chuyến đi và thành viên

### Endpoint demo để kiểm tra kết nối

Trong bản thử nghiệm giao diện, `GET /v1/demo/trip` trả dữ liệu chuyến mẫu gồm Trip, thành viên, lịch trình và chi phí để xác minh đường truyền PostgreSQL → Express → Expo Go. Endpoint chỉ đọc, không yêu cầu token và chỉ được bật khi `NODE_ENV` khác `production` (có thể tắt bằng `ENABLE_DEMO_ENDPOINT=false`); không dùng endpoint này thay cho quyền truy cập của API MVP. Seed bằng `pnpm backend:seed` trên database dev/test.

### Chuyến đi

- `POST /trips` — tạo Trip; yêu cầu `Idempotency-Key`.
- `GET /trips?cursor=...` — danh sách Trip mà người dùng hiện tại là thành viên.
- `GET /trips/{tripId}` — chi tiết Trip.
- `PATCH /trips/{tripId}` — cập nhật trường được phép như `name`, `startDate`, `endDate`; yêu cầu `If-Match` và `Idempotency-Key`.
- `DELETE /trips/{tripId}` — lưu trữ/soft-delete Trip; chỉ owner được phép.
- `PATCH /trips/{tripId}/owner` — owner chuyển quyền sở hữu cho một member `active`; yêu cầu `If-Match` và `Idempotency-Key`.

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

`name` sau trim dài 1–80 ký tự; `startDate` không sau `endDate`; `timeZone` phải là IANA time-zone hợp lệ. `PATCH /trips/{tripId}` chỉ nhận các field này và trả Trip đầy đủ với version mới. Trip list/detail trả cùng schema Trip; list dùng `{ "items": [...], "nextCursor": null }`. Xóa Trip là soft-delete (`204`); Trip đã lưu trữ không còn xuất hiện trong list/snapshot và các thao tác tiếp theo trả `404 NOT_FOUND`.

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
- `POST /trips/{tripId}/invites` — owner tạo mã mời dùng một lần, hết hạn sau 24 giờ.
- `DELETE /trips/{tripId}/invites/{inviteId}` — owner thu hồi lời mời.
- `POST /invites/accept` — người dùng hiện tại tham gia Trip; request yêu cầu `Idempotency-Key` và gửi `inviteCode` trong JSON body.
- `DELETE /trips/{tripId}/members/{memberId}` — owner loại thành viên; yêu cầu `If-Match` nếu membership có version.
- `DELETE /trips/{tripId}/members/me` — thành viên hiện tại tự rời Trip.

Tạo lời mời nhận body `{}` và trả `201 Created` theo Invite response bên dưới. Danh sách thành viên trả `{ "items": [...], "nextCursor": null }`. Thu hồi lời mời và loại/rời member trả `204`; thay đổi membership tăng version và tạo change record cho đồng bộ.

Chuyển quyền sở hữu là atomic. Request:

```json
{
  "newOwnerMemberId": "uuid"
}
```

Response `200 OK` trả Trip đã cập nhật với `ownerMemberId` mới và version mới. Owner không thể tự rời hoặc bị loại khỏi Trip khi chưa chuyển quyền; trả `409 OWNER_TRANSFER_REQUIRED`. Chuyển quyền cho member inactive/không thuộc Trip trả `422 VALIDATION_ERROR`.

Invite response:

```json
{
  "id": "uuid",
  "inviteCode": "<random-short-lived-code>",
  "expiresAt": "2026-12-13T06:00:00Z",
  "maxUses": 1
}
```

Request tham gia:

```json
{
  "inviteCode": "<random-short-lived-code>"
}
```

Mã mời là bearer secret: sinh tối thiểu 128 bit entropy, chỉ trả plaintext khi tạo, lưu dạng hash ở server, chỉ dùng một lần, hết hạn sau 24 giờ, có thể thu hồi và không ghi vào log. `expiresAt` do server tính là thời điểm tạo + 24 giờ. Backend phải kiểm tra quyền trên từng Trip. Không cho guest xem dữ liệu chỉ vì biết ID của Trip.

`POST /invites/accept` trả `201 Created` và membership mới; nếu caller đã là thành viên, trả membership hiện tại `200 OK`. Mã sai/không tồn tại trả `404 INVITE_NOT_FOUND`, mã hết hạn/thu hồi trả `410 INVITE_UNAVAILABLE`, mã đã dùng bởi danh tính khác trả `409 INVITE_ALREADY_USED`. Retry cùng `Idempotency-Key` trả lại kết quả đầu tiên.

Response `201 Created`:

```json
{
  "id": "member-uuid",
  "tripId": "trip-uuid",
  "userId": "user-uuid",
  "displayName": "An",
  "role": "member",
  "status": "active",
  "joinedAt": "2026-12-20T06:00:00Z",
  "leftAt": null,
  "version": 1
}
```

Member response có `id`, `userId`, `displayName`, `role` (`owner`, `member`), `status` (`active`, `inactive`), `joinedAt`, `leftAt` và `version`. Thành viên bị loại/rời Trip được đánh dấu inactive để giữ lịch sử; không cho chọn họ trong khoản chi mới. Owner phải chuyển quyền sở hữu trước khi tự rời Trip. Không trả access token hoặc thông tin thiết bị trong danh sách thành viên.

## 5. Lịch trình và điểm dừng

### Endpoint

- `GET /trips/{tripId}/stops?day=1&cursor=...` — danh sách điểm dừng theo ngày, thứ tự ổn định.
- `POST /trips/{tripId}/stops` — tạo điểm dừng; yêu cầu `Idempotency-Key`.
- `GET /trips/{tripId}/stops/{stopId}` — lấy chi tiết.
- `PATCH /trips/{tripId}/stops/{stopId}` — sửa tên, ghi chú, ngày, lịch dự kiến, tọa độ hoặc trạng thái; yêu cầu `If-Match` và `Idempotency-Key`.
- `DELETE /trips/{tripId}/stops/{stopId}` — xóa mềm; yêu cầu `If-Match` và `Idempotency-Key`.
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
`name` sau trim dài 1–120 ký tự; `note` tối đa 2,000 ký tự; `day` bắt đầu từ 1 và không vượt quá số ngày Trip; `scheduledAt` phải nằm trong ngày Trip theo `timeZone`. `PATCH` chỉ nhận field mutable `name`, `note`, `day`, `scheduledAt`, `location`, `status`; response trả Stop đầy đủ với version mới.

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

Thành công: list/detail `200`, create `201`, update/reorder `200`, delete `204`. Sai `day`, tên rỗng, tọa độ hoặc stop không thuộc Trip trả `422 VALIDATION_ERROR`; người không có quyền trả `404 NOT_FOUND` hoặc `403 FORBIDDEN` theo chính sách che giấu resource; reorder có version cũ trả `409 VERSION_CONFLICT` và không đổi thứ tự nào. Reorder response trả danh sách stop với `id`, `position`, `version`; thao tác không áp dụng một phần.

## 6. Chi phí

### Endpoint

- `GET /trips/{tripId}/expenses?cursor=...` — danh sách khoản chi.
- `POST /trips/{tripId}/expenses` — tạo khoản chi; yêu cầu `Idempotency-Key`.
- `GET /trips/{tripId}/expenses/{expenseId}` — chi tiết khoản chi.
- `PATCH /trips/{tripId}/expenses/{expenseId}` — sửa khi caller có quyền; yêu cầu `If-Match` và `Idempotency-Key`.
- `DELETE /trips/{tripId}/expenses/{expenseId}` — xóa mềm; yêu cầu `If-Match` và `Idempotency-Key`.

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

`memberIds` phải không rỗng, không trùng và chỉ gồm member `active`; server chuẩn hóa thứ tự UUID tăng dần trước khi phân bổ. `payerMemberId` phải là member `active` của cùng Trip. Thành công: list/detail `200`, create `201`, update `200`, delete `204`. `amountVnd <= 0`, split mode khác `equal`, danh sách chia rỗng/trùng/member inactive hoặc `stopId` thuộc Trip khác trả `422 VALIDATION_ERROR`. Chia làm tròn: `base = floor(amountVnd / memberCount)`, `remainder = amountVnd % memberCount`; các member đầu tiên theo UUID tăng dần nhận `base + 1`, các member còn lại nhận `base`. `title` sau trim dài 1–120 ký tự.

`PATCH` chỉ cho phép sửa `title` và `amountVnd`; thay đổi số tiền tính lại allocations trên đúng danh sách thành viên của khoản chi lúc tạo. Không đổi `payerMemberId` hoặc danh sách người chia sau khi tạo. Xóa mềm loại khoản chi khỏi settlement nhưng giữ lịch sử cho đồng bộ.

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

Invariant: `amountVnd > 0`, `sum(allocations.amountVnd) == amountVnd`, allocations không âm và chỉ tham chiếu thành viên đang hoạt động trong Trip khi tạo khoản chi. Thành viên rời/bị loại không được chọn cho khoản chi mới; dữ liệu và allocations lịch sử được giữ nguyên. Việc chỉnh sửa khoản chi cũ vẫn kiểm tra quyền người tạo và không thay đổi danh tính thành viên lịch sử.

## 7. Số dư và quyết toán (MVP); VietQR (ngoài MVP)

- `GET /trips/{tripId}/settlement` — tính số dư hiện tại từ các khoản chi hợp lệ.
- `POST /trips/{tripId}/settlement/qr` — phần mở rộng sau MVP, chưa triển khai trong MVP.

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

Quy ước: `netBalanceVnd = tổng đã trả − tổng phần được phân bổ`; số âm là người cần trả, số dương là người được nhận. Settlement tính toàn bộ expense chưa xóa, gồm allocations và payer của member inactive, để không xóa nợ/lịch sử khi rời Trip. Server tạo transfers bằng greedy deterministic: debtor và creditor được sort theo member UUID tăng dần; mỗi bước ghép người nợ đầu tiên với người nhận đầu tiên, chuyển `min(abs(debt), credit)`, rồi bỏ số dư đã về 0. Kết quả ổn định và giảm số giao dịch nhưng không cam kết tối thiểu toàn cục. Tổng balance phải bằng 0; tổng tiền gửi và nhận trong transfers phải cân bằng.

Các endpoint tài khoản/QR dưới đây là phần mở rộng sau MVP; app MVP không thu thập hoặc lưu thông tin tài khoản ngân hàng:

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

Nếu triển khai phần mở rộng này sau MVP, cần chọn provider và rà soát bảo vệ dữ liệu trước khi lưu tài khoản. QR chỉ khởi tạo thao tác chuyển khoản; `paymentStatus` không được đổi sang paid nếu không có cơ chế đối soát đáng tin cậy.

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

Ví dụ result conflict:

```json
{
  "clientMutationId": "mutation-uuid",
  "status": "conflict",
  "entityId": "entity-uuid",
  "currentEntity": {
    "id": "entity-uuid",
    "version": 8,
    "updatedAt": "2026-12-20T02:00:00Z"
  },
  "error": {
    "code": "VERSION_CONFLICT",
    "message": "Bản ghi đã được cập nhật trên thiết bị khác."
  }
}
```

Server lưu kết quả theo `(userId, clientMutationId)` trong suốt thời gian Trip còn tồn tại để retry an toàn. Client chỉ xóa mutation khỏi outbox sau khi nhận `applied` hoặc `duplicate`; xung đột/lỗi cần được giữ lại cho đến khi được giải quyết. Batch được xử lý theo thứ tự, mỗi mutation độc lập; dependency chưa thành công làm mutation phụ thuộc `rejected`, còn lỗi một mutation không rollback các mutation khác đã áp dụng.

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

Server giữ change history/cursor trong suốt thời gian Trip còn tồn tại. Khi thành viên bị thu hồi quyền, cursor và snapshot không còn cấp quyền đọc Trip đó; các request tiếp theo trả `404 NOT_FOUND` hoặc `403 FORBIDDEN` theo chính sách che giấu resource.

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
    "code": "VALIDATION_ERROR",
    "message": "Dữ liệu gửi lên chưa hợp lệ.",
    "fields": {
      "amountVnd": {
        "code": "MUST_BE_POSITIVE",
        "message": "Số tiền phải lớn hơn 0."
      }
    },
    "requestId": "uuid",
    "currentVersion": null
  }
}
```

`fields` là object rỗng với lỗi không gắn với field; `currentVersion` là `null` nếu lỗi không liên quan version. Lỗi conflict có thể kèm `currentEntity` khi caller được quyền đọc entity đó. Không trả stack trace, SQL hoặc secret trong `message`.

Mã HTTP chính:

- `400 BAD_REQUEST` — JSON không hợp lệ hoặc tham số sai.
- `408 REQUEST_TIMEOUT` — server không hoàn tất request trong timeout.
- `401 UNAUTHENTICATED` — token thiếu/hết hạn/không hợp lệ.
- `403 FORBIDDEN` — không đủ quyền cho thao tác.
- `404 NOT_FOUND` — resource không tồn tại hoặc không thể hiện cho caller.
- `409 VERSION_CONFLICT`, `IDEMPOTENCY_KEY_REUSED`, `ID_ALREADY_EXISTS`, `INVITE_ALREADY_USED` hoặc `OWNER_TRANSFER_REQUIRED` — xung đột; dữ liệu không bị ghi đè.
- `410 CURSOR_EXPIRED` hoặc `INVITE_UNAVAILABLE` — cursor/mã mời hết hạn hoặc không còn hợp lệ.
- `422 VALIDATION_ERROR` — field hợp lệ về cú pháp nhưng vi phạm quy tắc nghiệp vụ.
- `428 PRECONDITION_REQUIRED` — thiếu `If-Match` cho cập nhật/xóa cần version.
- `429 RATE_LIMITED` — vượt giới hạn; có thể có `Retry-After`.
- `500 INTERNAL_ERROR`, `502 BAD_GATEWAY`, `503 SERVICE_UNAVAILABLE`, `504 GATEWAY_TIMEOUT` — lỗi server/dịch vụ tạm thời.

Error body luôn theo schema chung. `fields` là object rỗng nếu lỗi không thuộc field; nếu validation lỗi, mỗi key field ánh xạ tới `{ "code": "...", "message": "..." }`. `requestId` khớp `X-Request-Id` nếu client gửi, nếu không server tạo ID. Không trả stack trace, SQL hoặc secret trong `message`.

| Nhóm endpoint | Thành công | Lỗi nghiệp vụ/HTTP chính |
|---|---|---|
| `POST /auth/guest` | `201` | `422 VALIDATION_ERROR`, `429 RATE_LIMITED`, `503 SERVICE_UNAVAILABLE` |
| `POST /auth/refresh` | `200` | `401 UNAUTHENTICATED/REFRESH_TOKEN_REUSE`, `429 RATE_LIMITED` |
| `/me` | `GET/PATCH 200` | `401`, `422` |
| Trip create/list/detail/update/archive/transfer owner | `POST 201`, `GET/PATCH 200`, `DELETE 204` | `401`, `403`, `404`, `409 VERSION_CONFLICT/OWNER_TRANSFER_REQUIRED`, `422`, `428` |
| Invite create/revoke/accept | `POST 201`, `DELETE 204`; accept existing membership `200` | `401`, `403`, `404 INVITE_NOT_FOUND`, `409 INVITE_ALREADY_USED`, `410 INVITE_UNAVAILABLE`, `422` |
| Stop list/detail/create/update/delete/reorder | `GET 200`, `POST 201`, `PATCH 200`, `DELETE 204`, reorder `200` | `401`, `403`, `404`, `409 VERSION_CONFLICT`, `422`, `428` |
| Expense list/detail/create/update/delete | `GET 200`, `POST 201`, `PATCH 200`, `DELETE 204` | `401`, `403`, `404`, `409 VERSION_CONFLICT/IDEMPOTENCY_KEY_REUSED`, `422`, `428` |
| Settlement | `GET 200` | `401`, `403`, `404`, `422` |
| Sync batch/changes/snapshot | `POST/GET 200`; per-mutation result is in response body | `401`, `403`, `404`, `410 CURSOR_EXPIRED`, `422`; conflicts/rejections use each mutation's `status` and `error` in the `200` response |
| Realtime ticket | `POST 201` | `401`, `403`, `404`, `429`; WebSocket handshake rejected if ticket invalid/expired |

Mutation đang offline được giữ trong outbox và chỉ gửi lại khi có mạng. Lỗi mạng, `408`, `429`, `500`, `502`, `503`, `504` được retry theo exponential backoff 1, 2, 4, 8 giây, tăng dần tối đa 60 giây và thêm jitter; ưu tiên `Retry-After` nếu server gửi. Với `401`, client refresh token một lần rồi retry request một lần; nếu refresh thất bại, giữ nguyên outbox/cache, báo rõ session hết hạn và không tự tạo guest identity mới. Không retry `400`, `403`, `404`, `409`, `410`, `422` hoặc `428` nếu chưa xử lý nguyên nhân. Outbox tồn tại qua lần khởi động lại app; conflict/rejection phải hiển thị cho người dùng tới khi họ giải quyết hoặc bỏ mutation. Mọi retry mutation dùng lại cùng idempotency key/`clientMutationId`; sau khi người dùng chọn áp dụng lại conflict, client tạo mutation ID mới với `baseVersion` mới nhất.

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
