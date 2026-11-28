# Completed — Khách (chưa đăng nhập) chat trên kênh — Web

| Working Plan | Backend | Ngày |
| --- | --- | --- |
| `docs/plans/working/2026-11-28-guest-chat.md` | TSD `../nexuslive-be/docs/plans/technical/2026-11-28-guest-chat.md` v1.0 (Approved), dùng làm contract đóng băng; backend triển khai song song | 2026-11-28 |

## 1. Đã giao

- **Kiểu và parser:**
  - `ChatMode.guestChat` (`parseMode`: chỉ `true` mới bật, thiếu → `false`); `ChatSettingsInput` cho `PUT` (bỏ
    `guestChat` = server giữ nguyên).
  - Huy hiệu `GUEST` trong `ChatBadge` / `BADGES` / `BADGE_RANK` (xếp đầu, không bao giờ bị cắt khỏi 3 huy hiệu).
  - `Restriction.guest` (`guest === true`).
- **Biệt danh** (`lib/guest-name.ts`): `cleanGuestName` (NFC, gộp khoảng trắng như server), `guestNameError` (3–20 ký
  tự; chữ, chữ số, khoảng trắng, `_ - .`; ít nhất một chữ hoặc số), `isGuestName`, `guestName()` / `rememberGuestName()`
  với key `nxl.guestName`, storage bị chặn thì giữ trong bộ nhớ trang (cùng pattern `anon-id.ts`).
- **Composer** (`lib/errors.ts`):
  - `ComposerInput.mode`: khách ở kênh bật guest chat đi luồng `ready` / `locked` / `offline` như tài khoản.
  - Guest chat tắt → nút "Đăng nhập để trò chuyện". Followers-only / Subs-only (theo mode hoặc khóa từ server) →
    `{kind: 'guest', byMode: true}`, nút "Đăng nhập để chat khi chế độ này bật".
  - `errorEffect('VALIDATION_FAILED')` có `details.guestName` → `{ guestName: REQUIRED|LENGTH|FORMAT|TAKEN|BLOCKED }`;
    không có thì vẫn `notice invalid`. `CHAT_SLOW_MODE`, `RATE_LIMITED`, `CHAT_CONTENT_BLOCKED LINK` dùng mapping sẵn có.
- **`use-chat-room`:** khách chưa có biệt danh → mở `GuestNameDialog`, bản nháp giữ trong ô; frame
  `data: {body, guestName}` (cả khi Gửi lại); tin tạm tác giả `{id: 'guest', username: '', displayName: biệt danh,
  badges: ['GUEST']}`; lỗi `guestName` từ server → mở lại hộp thoại kèm lý do, bản nháp trả về ô, lưu tên mới thì gửi lại.
- **`chat-state`:**
  - `mode_change` chỉ đổi `guestChat` (hoặc `blockLinks`) → cập nhật `room.mode`, không thêm dòng hệ thống.
  - `isOwnPending` của khách: cùng `body`, cả hai có `GUEST`, cùng `displayName` → `message` tới trước `ack` vẫn một dòng.
  - `user_cleared` / `user_restored`: khách lấy guest key từ chính dòng nó đã gửi trong trang (xem §2).
- **Giao diện:**
  - `GuestNameDialog` (Dialog + TextField sẵn có): kiểm tra cục bộ, lỗi server, Hủy / "Bắt đầu trò chuyện", đóng thì
    focus về ô chat.
  - `chat-input`: placeholder "Gửi tin với tên {{name}}", nút "Đổi biệt danh", giới hạn 200 ký tự, bộ đếm từ 160, tắt
    gợi ý @mention cho khách.
  - `chat-badge`: huy hiệu Khách là nhãn chữ có viền (không dùng màu làm tín hiệu duy nhất).
  - `permissions.messageMenu`: tác giả `GUEST` không có Chặn / Bỏ chặn; Xóa, Timeout, Ban, Ghim, Báo cáo, Ẩn giữ nguyên.
- **Studio:** `TermsPanel` có prop `showGuestChat`, switch `data-testid="guest-chat"` "Cho phép khách chat" ngay dưới
  switch chặn link (cùng mutation lạc quan). Chỉ `community-page` bật prop; `moderation-page` của mod không có switch.
- **Danh sách cấm:** dòng khách hiện biệt danh + nhãn Khách (`restriction-guest`) thay cho `@username`; toast dùng biệt
  danh; `testId` của nút gỡ là `lift-<guestKey>` cho khách (tài khoản giữ `lift-<username>`).
- **i18n vi/en** đúng bảng §3 của Working Plan.
- **Test:** `src/features/chat/lib/guest-chat.test.ts` (mới) + bổ sung `moderation-lib.test.ts`; E2E
  `e2e/guest-chat.spec.ts` (7 bước §5).

## 2. Lệch so với plan và giả định về contract

- **Đếm ngược 10 s phía client** (`CHAT_LIMITS.guestSlowSec = 10`, = default `CHAT_GUEST_SLOW`): sau khi gửi, nút gửi của
  khách đếm `max(slowSec, 10)`, như slow mode của tài khoản. Server vẫn là chuẩn: đổi config thì `CHAT_SLOW_MODE` /
  `retryAfterSec` sửa lại đồng hồ.
- **Khách tự nhận ra mình khi bị timeout / ban:** TSD không gửi guest key cho khách (`ready.userId = null`, `ack` chỉ có
  `messageId`, snapshot `me` không có id). Web lấy `user.id` của dòng `DELIVERED` có `clientMsgId` và huy hiệu `GUEST` làm
  key của mình. Giới hạn: khách chưa gửi tin nào trong trang này (vd. vừa tải lại) sẽ không khóa ngay khi nhận
  `user_cleared`; lần gửi kế tiếp nhận `CHAT_TIMED_OUT` / `CHAT_BANNED`, hoặc snapshot mới có `me.restriction`.
- **Followers-only / Subs-only** đổi ô chat khách sang nút đăng nhập ngay khi `mode_change` tới (đọc từ mode), không đợi
  khách gửi và nhận lỗi.
- **Snapshot `me.reason = UNAUTHORIZED` khi kênh bật guest chat** (TSD S4: `CHAT_REQUIRE_VERIFIED_EMAIL` hoặc không có
  `anonId`): web không dựa vào `me.reason` vì nó cũ đi sau `mode_change`; khách thấy ô nhập, gửi thì nhận `UNAUTHORIZED`
  và mở modal đăng nhập. Web luôn tạo `anonId`, nên chỉ xảy ra khi bật yêu cầu email.
- **Tên dành riêng** (`admin`, `khach`…) không kiểm phía client; server trả `TAKEN`. `details.guestName` lạ → coi như
  `FORMAT`.
- **Payload `PUT chat-settings`:** popover phòng và switch chặn link không gửi `guestChat`; chỉ switch guest chat gửi
  `guestChat`. Một mod dùng popover vì vậy không bao giờ nhận 403.
- Hộp thoại mod và toast trong phòng gọi khách bằng biệt danh (`username || displayName`), nên chữ hiện "@Mèo Con".
- Menu tin trên chính dòng của khách vẫn có Báo cáo / Ẩn (client không biết dòng nào là của mình trước khi có key);
  Báo cáo của khách đi qua modal đăng nhập như trước.

**Bổ sung sau duyệt (TSD v1.2, chủ dự án đồng ý 2026-11-28):** `ready.guestKey` được parse (`protocol.ts`), lưu trên
`RealtimeClient.guestKey` và dùng làm `myId` cho khách (`use-chat-room.ts`). Khách bị timeout/ban bị khóa ô nhập ngay cả khi
chưa gửi tin nào; `isOwnPending` so theo `guestKey` thay vì biệt danh. Cách suy từ dòng đã gửi giữ lại làm dự phòng khi server
cũ không gửi `guestKey`. Test mới: parse `guestKey`, khóa ô nhập trước tin đầu tiên. `pnpm typecheck`, `pnpm lint`,
`pnpm test` (44 file, 471 test): pass.

## 3. Sự cố

- Không có. Các fixture `ChatMode` trong `chat-state.test.ts`, `chat-sub.test.ts`, `chat-lib.test.ts` và kỳ vọng
  `parseRestrictions` được thêm `guestChat: false` / `guest: false`.

## 4. Kiểm tra

| Lệnh | Kết quả |
| --- | --- |
| `pnpm typecheck` | pass |
| `pnpm lint` (oxlint) | pass, không cảnh báo |
| `pnpm test` | 44 file, 470 test pass |
| `pnpm build` | pass |
| `playwright test e2e/guest-chat.spec.ts` | **chưa chạy**: stack đang chạy chưa có chat-svc bản guest chat; không bật/đổi Docker theo yêu cầu |
| Chạy lại `m3`, `m4-moderator`, `m4-creator`, `gift`, `takedown` | **chưa chạy** (cùng lý do) |

Chưa kiểm:

- Toàn bộ luồng với backend thật (frame `send`, mã lỗi, `mode_change`, `Restriction.guest`): chỉ code theo TSD v1.0.
- Render component (vitest chạy môi trường node, không có jsdom); chưa xem hộp thoại và nhãn Khách trên trình duyệt ở
  1440 / 375 px.

**E2E trên stack thật (2026-11-28, chạy từ worktree `feat/guest-chat`):** migration `20261128100001` áp lên `nxl_chat` dùng
chung, `chat-1`/`chat-2` build từ nhánh này, web dev server ở 5173 (Origin phải là 5173/5174 — chạy ở cổng khác thì
`/v1/ws` bị từ chối 403 do kiểm tra Origin, đúng thiết kế), `NXL_EDGE_AUTH_RATE=600r/m` tạm thời theo setup guide.

| Spec | Kết quả |
| --- | --- |
| `e2e/guest-chat.spec.ts` | pass (sau khi sửa spec: tìm dòng bị ẩn theo `data-message-id`, vì dòng đã ẩn không còn nội dung chữ) |
| `e2e/m3.spec.ts`, `e2e/guest-modal.spec.ts` | pass (5 test) |
| `e2e/m4-moderator.spec.ts` | pass (lần đầu 429 do giới hạn đăng nhập 10r/m; một lần dư moderator từ lần chạy bị crash → đã gỡ qua API) |
| `e2e/takedown.spec.ts` | pass |
| `e2e/gift.spec.ts` | 1 pass, 1 fail ở bước PSP giả (`502`) vì billing đang cấu hình SePay — không liên quan guest chat |

Sau khi chạy: đã `down 1` migration guest chat trên `nxl_chat` (về `20261015100001`), build lại chat từ commit gốc
`365e517`, trả nginx về `10r/m`, xóa DB `nxl_chat_guest_test`. Khi merge cần áp lại migration này.

## 5. Follow-ups

- Như §7 Working Plan: UI ban theo IP, biệt danh khách trong nexuslive-admin, công tắc guest chat trong popover phòng.
- Chạy `e2e/guest-chat.spec.ts` và bộ hồi quy khi backend guest chat có trên stack.
- Nếu backend thêm guest key vào `ack` hoặc snapshot `me`, bỏ cách suy key từ dòng đã gửi (`selfId` trong `chat-state`).
