# Sidebar: "Kênh đề xuất" hiện đủ 10 kênh — Web

| Track | Trạng thái | Ngày |
| --- | --- | --- |
| Standard (chỉ client, không đổi hợp đồng API; đổi yêu cầu NXL-C BR31) | **Approved** (2026-11-30) | 2026-11-30 |

## 1. Task Brief

- **Mục tiêu:** khối *Kênh đề xuất* ở sidebar của khách hiện chỉ có các kênh đang live (BR31), nên khi ít người phát
  nó gần như trống. Hiện đủ tối đa 10 kênh: kênh đang live trước, rồi các kênh ngoại tuyến có nội dung gần đây.
- **Trong phạm vi:**
  - `suggestedChannels()` (`src/app/shell/suggested-channels.ts`) nhận thêm danh sách video gần đây; sau các kênh live
    (thứ tự `GET /v1/streams/recommended?limit=10` như hiện nay), bù bằng kênh của các video công khai mới nhất
    (`GET /v1/vods/recommended?limit=24`, dùng chung cache với trang chủ), mỗi kênh một lần, bỏ kênh đã live, tối đa 10.
  - Mục ngoại tuyến: avatar mờ, dòng phụ *Ngoại tuyến* (chuỗi `discover:sidebar.offline` đã có), liên kết tới trang kênh
    `/:handle`, `data-testid="sidebar-channel-offline"` như danh sách theo dõi.
  - Hiện cả 10, không có nút *Xem thêm*.
  - Không có kênh live lẫn video → giữ chữ *Chưa có gợi ý* như hiện nay.
  - Cập nhật đặc tả `docs/ba/specs/NXL-C-*.md` BR31 (**[CHANGED v1.3]**).
- **Ngoài phạm vi:** khối *Kênh đề xuất* cho người đã đăng nhập (BR30/BR31 chỉ hiện danh sách theo dõi — có thể làm
  sau); API `GET /v1/channels/recommended` (BR31 đã bỏ); 18+ — `/vods/recommended` đã không trả nội dung 18+.
- **Giả định:** `Vod.channel` (`ChannelSummary`) đủ dữ liệu cho `ChannelItem` (id, handle, displayName, avatarUrl).
- **Câu hỏi mở:** không.

## 2. Impacted areas

| Lớp | Tệp | Thay đổi |
| --- | --- | --- |
| Hàm thuần | `src/app/shell/suggested-channels.ts` | trả `{ channel, stream? }`, bù kênh từ video |
| Sidebar | `src/app/shell/sidebar.tsx` | `SuggestedChannels`: thêm query video gần đây, render mục ngoại tuyến |
| Test | `src/app/shell/suggested-channels.test.ts` (đã có hoặc mới) | thứ tự live → ngoại tuyến, bỏ trùng, giới hạn 10 |
| Đặc tả | `../docs/ba/specs/NXL-C-*.md` | BR31 [CHANGED v1.3] |

Luồng có thể ảnh hưởng: `data-testid="suggested-channels"` / `sidebar-channel-live` mà E2E có thể dùng; danh sách
theo dõi của người đã đăng nhập (không đổi).

## 3. Contract changes

Không có.

## 4. Implementation steps

1. `suggestedChannels(streams, vods, max)` + test.
2. `SuggestedChannels` dùng thêm `useQuery(['vods', 'recommended', 24])` (chung cache trang chủ), render mục live như cũ
   và mục ngoại tuyến.
3. Sửa BR31 trong đặc tả.
4. `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`; xem tay ở chế độ khách (sidebar mở rộng và thu gọn).

## 5. Risks

- Hai lần gọi API cho sidebar ở mọi trang: lần gọi video dùng chung cache với trang chủ, `staleTime` mặc định của dự án.

## 6. Validation checklist

- [ ] `pnpm lint` · [ ] `pnpm typecheck` · [ ] `pnpm test` · [ ] `pnpm build`
- [ ] Khách: 2 kênh live đầu danh sách, tiếp theo kênh ngoại tuyến, tổng 10; bấm kênh ngoại tuyến mở trang kênh
- [ ] Sidebar thu gọn (icon rail) vẫn đúng; người đã đăng nhập vẫn chỉ thấy danh sách theo dõi

## 7. Acceptance criteria

- Given có 2 kênh live và nhiều kênh có video gần đây, When khách mở trang bất kỳ, Then *Kênh đề xuất* có 10 kênh:
  2 kênh live (có số người xem) rồi 8 kênh ngoại tuyến (mờ, dòng *Ngoại tuyến*, mở trang kênh).
