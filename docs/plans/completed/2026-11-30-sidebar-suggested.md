# Completed — Sidebar: "Kênh đề xuất" hiện đủ 10 kênh

Working Plan: [`../working/2026-11-30-sidebar-suggested.md`](../working/2026-11-30-sidebar-suggested.md) (Approved 2026-11-30).

## 1. Delivered

- `offlineSuggestions(vods, live, room)` (`src/app/shell/suggested-channels.ts`): kênh của các video công khai mới nhất,
  mỗi kênh một lần, bỏ kênh đang live, tối đa số chỗ còn lại.
- `SuggestedChannels` (`src/app/shell/sidebar.tsx`, khách): kênh live như cũ (`/v1/streams/recommended?limit=10`), rồi
  kênh ngoại tuyến từ `/v1/vods/recommended?limit=24` (query `['vods', 'recommended', 24]`, chung cache với trang chủ)
  cho đủ 10. Mục ngoại tuyến dùng `ChannelItem` như danh sách theo dõi: avatar mờ, dòng *Ngoại tuyến*, mở trang kênh,
  `data-testid="sidebar-channel-offline"`. Không có *Xem thêm*.
- Đặc tả `docs/ba/specs/NXL-C-discovery-and-navigation.md`: BR31 **[CHANGED v1.3]**, Version v1.3, dòng Changelog.

## 2. Deviations from the plan

- Không đổi chữ ký `suggestedChannels()` (đã có test trong `url-token.test.ts`); thêm hàm riêng `offlineSuggestions()`
  và test riêng `suggested-channels.test.ts`.

## 3. Issues encountered

- Không có.

## 4. Validation

| Command | Result |
| --- | --- |
| `pnpm lint` (oxlint) | pass, không cảnh báo |
| `pnpm typecheck` (`tsc -b`) | pass |
| `pnpm test` | pass — 47 file, 489 ca (thêm `suggested-channels.test.ts`, 2 ca) |
| `pnpm build` | pass |
| `pnpm e2e` | không chạy — stack demo |

| Kiểm tra tay (Chrome, khách) | Kết quả |
| --- | --- |
| *Kênh đề xuất*: 2 kênh live (số người xem) rồi 8 kênh ngoại tuyến, tổng 10 | pass |
| Mục ngoại tuyến trỏ tới trang kênh (`/ngoc_sinhton`, …) | pass |
| Sidebar thu gọn: 10 avatar, 2 có chấm live | pass |

Not tested: người đã đăng nhập (không đổi — vẫn chỉ danh sách theo dõi).

## 5. Follow-ups

- Khối *Kênh đề xuất* cho người đã đăng nhập (dưới danh sách theo dõi, bỏ kênh đã theo dõi) nếu cần.
