# Khách (chưa đăng nhập) chat trên kênh — Web

| Track | Trạng thái | Ngày |
| --- | --- | --- |
| Full (cross-repo, phía client) | **Approved** (2026-11-28) | 2026-11-28 |

Hợp đồng do backend sở hữu, không chép lại ở đây:

- Working Plan backend: `../nexuslive-be/docs/plans/working/2026-11-28-guest-chat.md`.
- TSD: `../nexuslive-be/docs/plans/technical/2026-11-28-guest-chat.md`. Các mục liên quan:
  - §4.5: WS `send.data.guestName`, tin khách có `badges ["GUEST"]` và `username ""`, `mode.guestChat`, snapshot `me` của
    khách;
  - §4.6: REST `ChatSettings.guestChat`, `PUT` với `guestChat?`, `Restriction.guest`;
  - §6: mã lỗi. Không có mã mới; dùng `VALIDATION_FAILED details.guestName = REQUIRED|LENGTH|FORMAT|TAKEN|BLOCKED`,
    `UNAUTHORIZED`, `CHAT_SLOW_MODE`, `RATE_LIMITED`, `CHAT_CONTENT_BLOCKED LINK`, `403 FORBIDDEN`.

Thứ tự: bắt đầu tích hợp khi backend đạt Completed Plan, hoặc khi hai bên chốt TSD v1.0 làm mock.

## 1. Task Brief

- **Mục tiêu:**
  - Ở kênh đã bật guest chat, khách thấy ô chat dùng được. Lần gửi đầu, web hỏi biệt danh và nhớ nó trong `localStorage`;
    các lần sau gửi kèm biệt danh.
  - Mọi người thấy tin khách có huy hiệu **Khách**.
  - Mod và streamer xóa, ghim, timeout, ban khách từ menu tin. Studio hiện khách trong danh sách bị cấm.
  - Chủ kênh bật/tắt "Cho phép khách chat" trong Studio.
- **Trong phạm vi:**
  - Kiểu dữ liệu và parser:
    - `ChatMode.guestChat`;
    - huy hiệu `GUEST` trong `ChatBadge` / `BADGES` / `BADGE_RANK`;
    - `Restriction.guest`.
  - Composer:
    - `composerView`: khách ở kênh bật guest chat đi theo luồng `ready`/`locked` như người dùng;
    - khi bị chặn vì guest chat tắt, Followers-only hoặc Subs-only (`UNAUTHORIZED` / `CHAT_FOLLOWERS_ONLY` /
      `CHAT_SUBS_ONLY`), khách vẫn thấy nút đăng nhập.
  - Hộp thoại biệt danh `GuestNameDialog`:
    - kiểm tra phía client cùng luật với server: 3–20 ký tự; chữ, số, khoảng trắng, `_ - .`;
    - lưu `nxl.guestName`;
    - nút "Đổi biệt danh" trong ô chat của khách.
  - `use-chat-room.send` của khách:
    - frame `data: {body, guestName}`;
    - tin tạm (optimistic) có tác giả `{id: 'guest', username: '', displayName: biệt danh, badges: ['GUEST']}`.
  - `errorEffect` nhận `details.guestName`: mở lại hộp thoại kèm thông báo (trùng, có từ cấm, sai định dạng).
  - Giao diện:
    - `chat-badge.tsx` thêm kiểu cho huy hiệu `GUEST` ("Khách");
    - `permissions.messageMenu` không có Chặn/Bỏ chặn khi tác giả là khách (tài khoản không tồn tại). Xóa, Timeout, Ban,
      Ghim, Báo cáo, Ẩn vẫn giữ;
    - không mở user card cho khách. Đã đúng sẵn vì `chat-message.tsx` chỉ mở khi `username` khác rỗng.
  - Studio → Cộng đồng → tab **Từ khóa chặn** (`terms-panel.tsx`):
    - thêm switch **"Cho phép khách chat"** ngay dưới switch chặn link, cùng pattern mutation lạc quan;
    - chỉ hiện khi panel ở Studio của chủ kênh. Trang Kiểm duyệt (`moderation-page.tsx`) dùng chung `TermsPanel` cho mod nên
      ẩn switch này đi, vì mod gửi lên sẽ nhận 403.
  - `restrictions-panel.tsx`: dòng của khách hiện biệt danh và nhãn Khách thay cho `@username`; `testId` dùng `user.id`.
  - i18n vi/en; unit test; E2E `e2e/guest-chat.spec.ts`.
- **Ngoài phạm vi:**
  - Ban theo IP, user card cho khách, khách @mention, khách báo cáo.
  - Hiển thị trong nexuslive-admin.
  - Popover chế độ chat trong phòng (`chat-settings.tsx`) không có công tắc guest chat. Popover vẫn gửi payload thiếu
    `guestChat`, server giữ nguyên giá trị.
- **Giả định:**
  - Biệt danh lưu trong `localStorage` cạnh `nxl.anonId` (key `nxl.guestName`). Storage bị chặn thì biệt danh chỉ sống trong
    trang hiện tại, như `anonId`.
  - Huy hiệu `GUEST` là dấu hiệu duy nhất cho biết tác giả là khách. Web không suy ra điều này từ `username === ''`.
  - Giới hạn độ dài phía client cho khách là 200 ký tự (bằng default `CHAT_GUEST_MAX_CHARS`). Bộ đếm ký tự hiện từ 160.
- **Open questions:** không có câu nào riêng cho web. Open question 1–2 của backend (ban theo IP, tên khách ở admin) nếu
  được chọn sẽ thêm việc cho Studio và admin.

## 2. Màn hình và thành phần bị ảnh hưởng

| Khu vực | File | Thay đổi |
| --- | --- | --- |
| Kiểu | `src/features/chat/types.ts` | `ChatMode.guestChat: boolean`; `ChatBadge` thêm `'GUEST'` |
| Parser | `src/features/chat/lib/parse.ts` | `parseMode` đọc `guestChat === true`; `BADGES` thêm `GUEST` |
| Hiển thị | `src/features/chat/lib/appearance.ts`, `components/chat-badge.tsx` | hạng và kiểu cho `GUEST` (nhãn chữ "Khách", không dùng màu làm tín hiệu duy nhất) |
| Composer | `src/features/chat/lib/errors.ts` | `ComposerInput.guestChat`; `composerView` cho khách; `errorEffect` với `details.guestName` → `{ guestName: reason }`; `effectFromMe` không xóa khóa của khách khi `reason` không phải `UNAUTHORIZED` |
| Composer | `src/features/chat/components/chat-input.tsx` | nhánh `guest` giữ nguyên khi guest chat tắt; khi bật: textarea bình thường + "Đổi biệt danh"; bộ đếm theo giới hạn của khách |
| Dialog mới | `src/features/chat/components/guest-name-dialog.tsx` | dùng `Dialog` sẵn có; ô nhập, kiểm tra cục bộ, lỗi từ server, nút Lưu/Hủy, focus trả về ô chat |
| Lưu biệt danh | `src/features/chat/lib/guest-name.ts` | `guestName()` / `rememberGuestName()` / `isGuestName()`; cùng pattern try/catch storage như `anon-id.ts` |
| Hook | `src/features/chat/hooks/use-chat-room.ts` | `send` của khách: thiếu biệt danh → mở dialog; gửi `{ body, guestName }`; tin tạm của khách |
| State | `src/features/chat/lib/chat-state.ts` | **(1)** `mode_change`: hiện `sameMode` chỉ so `slowSec/followersMin/subsOnly`. Nếu chỉ `blockLinks` đổi thì cập nhật `room.mode`, còn lại trả `state` nguyên. Một thay đổi chỉ ở `guestChat` vì vậy bị **bỏ qua** và ô chat khách không đổi. Phải cập nhật `room.mode` khi `guestChat` đổi, không thêm dòng hệ thống. **(2)** `isOwnPending` so tác giả bằng `myId`, mà khách thì `myId = null`. Nếu `message` tới trước `ack` sẽ thành hai dòng. Với khách, so thêm `badges` có `GUEST` + `displayName === biệt danh` + `body` (client không biết `guestKey`) |
| Hằng số | `src/features/chat/lib/constants.ts` | `CHAT_LIMITS.guestMaxChars = 200`, `guestNameMin = 3`, `guestNameMax = 20` |
| Menu | `src/features/moderation/lib/permissions.ts` | `messageMenu`: tác giả `GUEST` → không `block`/`unblock` |
| Studio | `src/features/moderation/components/terms-panel.tsx` | prop `showGuestChat`; switch `guest-chat` (`data-testid="guest-chat"`) |
| Studio | `src/features/studio/community-page.tsx` | truyền `showGuestChat` cho `TermsPanel` |
| Danh sách cấm | `src/features/moderation/types.ts`, parser restrictions, `components/restrictions-panel.tsx` | `Restriction.guest`; tên + nhãn Khách; toast và `testId` không dùng `@username` rỗng |
| Kiểu API | `src/features/chat/types.ts` `ChatSettings` (= `ChatMode & {updatedAt}`) | có `guestChat` nhờ `ChatMode` |
| i18n | `src/locales/{vi,en}/chat.json`, `moderation.json` | xem §3 |

Luồng hiện có có thể vỡ:

- `composerView` và `effectFromMe` đổi. Unit test `chat-state.test.ts` và `chat-lib.test.ts` phải giữ mọi ca cũ.
- `m3.spec.ts` kiểm tra khách thấy "Đăng nhập để trò chuyện". Kênh seed mặc định tắt guest chat nên test này vẫn qua.
- `terms-panel` mutation gửi đủ payload. Thiếu `guestChat` thì server giữ nguyên, nên switch chặn link không tắt guest chat.
- Hai `TABS` của Studio và `moderation-page` dùng chung `TermsPanel` và `RestrictionsPanel`.

## 3. i18n

`chat.json` (vi / en):

| Key | vi | en |
| --- | --- | --- |
| `badge.GUEST` | Khách | Guest |
| `guestName.title` | Chọn biệt danh để trò chuyện | Pick a nickname to chat |
| `guestName.label` | Biệt danh | Nickname |
| `guestName.hint` | 3–20 ký tự: chữ, số, khoảng trắng, _ - . Mọi người sẽ thấy nhãn Khách cạnh tên bạn. | 3–20 characters: letters, digits, spaces, _ - . Everyone sees a Guest label next to it. |
| `guestName.save` | Bắt đầu trò chuyện | Start chatting |
| `guestName.change` | Đổi biệt danh | Change nickname |
| `guestName.error.REQUIRED` | Hãy nhập biệt danh. | Enter a nickname. |
| `guestName.error.LENGTH` | Biệt danh cần 3–20 ký tự. | A nickname has 3–20 characters. |
| `guestName.error.FORMAT` | Chỉ dùng chữ, số, khoảng trắng và _ - . | Use letters, digits, spaces and _ - . only. |
| `guestName.error.TAKEN` | Tên này đã có người dùng hoặc được dành riêng. | This name belongs to someone or is reserved. |
| `guestName.error.BLOCKED` | Biệt danh có từ bị kênh chặn. | The nickname contains a blocked word. |
| `input.guestPlaceholder` | Gửi tin với tên {{name}} | Chat as {{name}} |
| `input.guestLogin` | Đăng nhập để chat khi chế độ này bật | Sign in to chat in this mode |

`moderation.json`:

| Key | vi | en |
| --- | --- | --- |
| `terms.guestToggle` | Cho phép khách chat | Let guests chat |
| `terms.guestDesc` | Người chưa đăng nhập được gửi tin với biệt danh, nhãn Khách, tối đa 1 tin / 10 giây, không gửi được link. | Signed-out viewers chat under a nickname with a Guest label, at most one message per 10 s, no links. |
| `restrictions.guest` | Khách | Guest |

`input.guest` ("Đăng nhập để trò chuyện") giữ nguyên.

## 4. Implementation steps

| # | Bước | Giờ |
| --- | --- | --- |
| 1 | Kiểu + parser (`guestChat`, `GUEST`, `Restriction.guest`) + test parser | 1.0 |
| 2 | `guest-name.ts` (lưu, kiểm tra) + test | 0.5 |
| 3 | `errors.ts`: `composerView`, `errorEffect` / `effectFromMe` cho khách + test bảng | 1.5 |
| 4 | `GuestNameDialog` + gắn vào `chat-input` (nút đổi, placeholder, bộ đếm 200) | 2.5 |
| 5 | `use-chat-room.send` cho khách (frame, tin tạm, mở dialog khi thiếu tên hoặc khi lỗi `guestName`); `chat-state` (`mode_change` với `guestChat`, `isOwnPending` cho khách) + test | 2.0 |
| 6 | Huy hiệu Khách; `permissions.messageMenu` bỏ chặn cho khách + test | 1.0 |
| 7 | Studio: switch trong `TermsPanel` (chỉ ở Studio) | 1.0 |
| 8 | `restrictions-panel` cho dòng khách | 1.0 |
| 9 | i18n vi/en | 0.5 |
| 10 | E2E `e2e/guest-chat.spec.ts` + chạy lại `m3`, `m4-moderator`, `m4-creator` | 3.0 |
| | **Tổng web** | **≈ 14 h** |

## 5. Kiểm tra

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`.
- Unit:
  - `composerView`: khách × {guest chat tắt, bật, Followers-only, Subs-only, timeout, ban, slow};
  - `errorEffect` `VALIDATION_FAILED` có hoặc không có `guestName`;
  - `parseMode` thiếu `guestChat` → `false`;
  - `mode_change` chỉ đổi `guestChat` → `room.mode` cập nhật, không thêm dòng;
  - `message` khách tới trước `ack` → một dòng;
  - `messageMenu` với tác giả `GUEST`;
  - `isGuestName`.
- E2E `e2e/guest-chat.spec.ts` (cần stack backend, ffmpeg như `m3`):
  1. Kênh seed live. Khách mở trang và thấy "Đăng nhập để trò chuyện" (guest chat tắt).
  2. Creator bật "Cho phép khách chat" trong Studio → Cộng đồng → Từ khóa chặn. Ô chat của khách đổi ngay theo
     `mode_change`, không cần tải lại.
  3. Khách gửi tin: hộp thoại biệt danh hiện ra. Thử nhập username của creator → lỗi "đã có người dùng". Nhập tên hợp lệ →
     tin hiện ở người xem đã đăng nhập kèm huy hiệu Khách.
  4. Khách gửi tiếp ngay → đếm ngược slow mode. Gửi link → thông báo chặn link.
  5. Creator mở menu tin của khách: không có "Chặn", có Timeout → chọn 1 phút. Tin của khách bị ẩn, ô chat của khách khóa có
     đồng hồ. Studio → Bị cấm có dòng khách với nhãn Khách → Gỡ.
  6. Creator bật Followers-only → khách thấy nút đăng nhập.
  7. Creator tắt guest chat → khách quay về "Đăng nhập để trò chuyện".
- Chạy lại: `m3.spec.ts`, `m4-moderator.spec.ts`, `m4-creator.spec.ts`, `gift.spec.ts`, `takedown.spec.ts`.

## 6. Rủi ro

- **Web cũ đang mở khi creator bật cờ** (cache CDN, tab mở lâu): khách vẫn thấy nút đăng nhập, người xem thấy tin khách
  không có huy hiệu. Thứ tự deploy là backend → web, và chỉ bật cờ sau khi web đã deploy.
- **Biệt danh mất khi đổi trình duyệt hoặc xóa storage:** khách nhập lại. `anonId` cũng mới, nên các hạn chế cũ không đi
  theo. Đây là giới hạn đã biết (Open question 1 của backend).
- **Tin tạm của khách:** `ack` khớp theo `clientMsgId`. Sự kiện `message` tới sau thì `onMessage` thay cả tin theo id
  (`byId`), nên tác giả tạm `id: 'guest'` được thay bằng `guestKey`. Nếu `message` tới **trước** `ack`, phải dùng luật khớp
  riêng của khách (§2, State (2)). Hai khách trùng biệt danh gửi trùng nội dung cùng lúc có thể bị gộp một dòng tạm. Trường
  hợp này hiếm và vô hại.
- `mode_change` chỉ đổi `guestChat` sẽ bị bỏ qua nếu không sửa `chat-state` (§2, State (1)). Có unit test riêng.

## 7. Follow-ups

- Giao diện ban theo IP, nếu backend làm Open question 1.
- Biệt danh khách trong nexuslive-admin (báo cáo, evidence), nếu backend làm Open question 2.
- Công tắc guest chat trong popover chế độ chat của phòng (chỉ chủ kênh).
