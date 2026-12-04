# Completed — Trang chủ và Khám phá hiện nhiều nội dung hơn

Working Plan: [`../working/2026-11-29-browse-videos.md`](../working/2026-11-29-browse-videos.md) (Approved 2026-11-29).

## 1. Delivered

- **Trang chủ** (`src/app/home-page.tsx`):
  - Khối mới **Buổi phát gần đây** (`data-testid="home-broadcasts"`) sau *Kênh trực tiếp đề xuất*: bản ghi buổi phát
    đã kết thúc (nguồn LIVE), tối đa 8.
  - **Video đề xuất** (`home-videos`) chỉ còn video tải lên, tối đa 8 (trước: 4, mọi nguồn).
  - *Buổi phát gần đây*: `GET /v1/vods/recommended?limit=24`, lấy phần nguồn LIVE bằng `splitBySource()`.
    *Video đề xuất*: `newestUploads()` đọc `GET /v1/vods?limit=24` từng trang (tối đa 3) tới khi đủ 8 video tải lên
    (cả hai trong `src/features/home/lib/split-vods.ts`). Khối rỗng tự ẩn; mỗi khối có "Xem tất cả" →
    `/browse?view=videos`.
  - **Danh mục phổ biến** hiện 12 (trước: 6).
- **Khám phá** (`/browse`): chế độ thứ ba **Video & phát lại** (`?view=videos`), `VideosMode` trong
  `browse-page.tsx`: `GET /v1/vods` mới nhất trước, mọi nguồn, phân trang `LoadMore`, pill nhóm truyền danh sách id
  danh mục (CSV); nhóm không có danh mục nào → trạng thái rỗng. `browse-params.ts`: `BrowseView` thêm `'videos'`.
- Chuỗi vi/en: `home.recentBroadcasts.heading`, `discover.browse.views.videos`, `discover.browse.videosEmptyTitle`.

## 2. Deviations from the plan

- Kế hoạch cho hai khối dùng chung một lần gọi `/recommended?limit=24` rồi tách nguồn. Trên dữ liệu demo, 22/24 mục
  mới nhất là bản ghi nên *Video đề xuất* chỉ còn 2 thẻ — đúng rủi ro đã ghi ở §1. Khối video tải lên chuyển sang
  `newestUploads()` (tối đa 3 trang × 24 của `GET /v1/vods`, không đổi API). Cách đúng lâu dài vẫn là tham số `source`
  phía backend (§5).

- "Xem tất cả" của hai khối video dùng lại chuỗi `popularCategories.seeAll` thay vì thêm khóa `recommendedVideos.seeAll`
  (cùng nội dung "Xem tất cả" / "See all").
- E2E: không thêm bước mới — `m4-discovery.spec.ts` chỉ đi qua chế độ *Danh mục*, không phụ thuộc phần đã đổi.

## 3. Issues encountered

- Không có.

## 4. Validation

| Command | Result |
| --- | --- |
| `pnpm lint` (oxlint) | pass, không cảnh báo |
| `pnpm typecheck` (`tsc -b`) | pass |
| `pnpm test` | pass — 46 file, 485 ca (thêm `split-vods.test.ts` gồm `splitBySource` / `newestUploads`, và một ca `view=videos` trong `discover-lib.test.ts`) |
| `pnpm build` | pass |
| `pnpm e2e` | không chạy — cần đủ stack E2E và dữ liệu sạch; đang dùng stack demo đã nạp dữ liệu |

| Kiểm tra tay (Chrome, stack demo qua edge `:8080`) | Kết quả |
| --- | --- |
| Trang chủ: *Buổi phát gần đây* 8 thẻ "XEM LẠI", *Video đề xuất* 8 thẻ "VIDEO" (khi 22/24 mục mới nhất là bản ghi) | pass |
| Trang chủ: 12 danh mục (2 hàng ở `xl`) | pass |
| `/browse?view=videos`: lưới gồm cả bản ghi và video tải lên | pass |
| `/browse?view=videos&group=GAMES`: chỉ còn video có danh mục thuộc nhóm Games | pass |
| Hai chế độ cũ (*Danh mục*, *Kênh live*) | pass, không đổi |

Not tested: trạng thái lỗi mạng của `VideosMode` (dùng nguyên `ErrorPanel` như tab Video trang danh mục); giao diện
điện thoại.

## 5. Follow-ups

- Backend: tham số `source` cho `GET /v1/vods` và `/v1/vods/recommended` để tách bản ghi / video tải lên ở server (hiện
  tách ở client trên 24 mục mới nhất — một nguồn có thể chiếm hết 24 mục).
- Bộ lọc nguồn (Tất cả / Xem lại / Video) trong chế độ *Video & phát lại* sau khi có tham số trên.
