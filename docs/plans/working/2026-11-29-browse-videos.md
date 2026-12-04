# Trang chủ và Khám phá hiện nhiều nội dung hơn (video, buổi phát đã kết thúc) — Web

| Track | Trạng thái | Ngày |
| --- | --- | --- |
| Standard (chỉ client, không đổi hợp đồng API) | **Approved** (2026-11-29) | 2026-11-29 |

## 1. Task Brief

- **Mục tiêu:** trang chủ và trang Khám phá đang trống so với lượng nội dung có sẵn: trang chủ lấy 12 video đề xuất
  nhưng chỉ hiện 4, chỉ hiện 6 danh mục, không có chỗ cho buổi phát đã kết thúc; Khám phá chỉ có *Danh mục* và
  *Kênh live*. Hiện nhiều nội dung hơn, tách rõ **buổi phát đã kết thúc** (bản ghi, nguồn LIVE) và **video tải lên**.
- **Trong phạm vi:**
  - **Trang chủ** (`src/app/home-page.tsx`):
    - Khối mới **"Buổi phát gần đây"** ngay sau *Kênh trực tiếp đề xuất*: tối đa 8 bản ghi (2 hàng), nguồn LIVE.
    - Khối **"Video đề xuất"** chỉ còn video tải lên (nguồn UPLOAD), tối đa 8 (2 hàng) thay vì 4.
    - Hai khối dùng chung một lần gọi `GET /v1/vods/recommended?limit=24` (tối đa của API) rồi tách theo `source`
      (`isUploaded()` đã có); khối nào rỗng thì ẩn như hiện nay.
    - Hai khối có liên kết "Xem tất cả" tới `/browse?view=videos`.
    - **"Danh mục phổ biến"** hiện 12 danh mục (2 hàng ở `xl`) thay vì 6.
  - **Khám phá** (`/browse`): chế độ thứ ba **"Video & phát lại"** (`?view=videos`), lưới `VodCard` mới nhất trước từ
    `GET /v1/vods` (mọi nguồn, phân trang cursor, `LoadMore`), lọc theo pill nhóm danh mục như *Kênh live*. Dùng lại
    `VodCard` / `VodCardSkeleton` / `VOD_GRID` / `useVodList` / `LoadMore` của tab *Video* trang danh mục.
  - Chuỗi vi + en; unit test cho tham số URL và hàm tách nguồn.
- **Ngoài phạm vi:** tham số `source` cho `GET /v1/vods` và `/recommended` (việc của backend — nếu cần lọc chính xác
  hơn ở phía server thì làm task riêng); sắp xếp theo lượt xem; khối kênh nổi bật (chưa có API danh sách kênh).
- **Giả định:**
  - `GET /v1/vods?category=` nhận nhiều id cách nhau bằng dấu phẩy (đã kiểm tra: `categoryIDs()` trong
    `nexuslive-be/services/stream/internal/controller/restapi/v1/discover.go` tách CSV, có giới hạn số id).
  - Tách nguồn ở client trên 24 video mới nhất là đủ cho trang chủ; khi một nguồn chiếm hết 24 mục, khối của nguồn kia
    ẩn (chấp nhận được, Khám phá vẫn liệt kê đủ).
  - Video không có danh mục chỉ hiện ở Khám phá khi chọn *Tất cả*.
- **Câu hỏi mở:** không.

## 2. Impacted areas

| Lớp | Tệp | Thay đổi |
| --- | --- | --- |
| Trang chủ | `src/app/home-page.tsx` | `RecentBroadcasts` mới; `RecommendedVideos` lọc UPLOAD, 8 mục; danh mục 12; chung query `['vods', 'recommended']` với `limit 24` |
| Hàm thuần | `src/features/home/lib/` (tệp mới `split-vods.ts`) | `splitBySource(vods)` → `{ broadcasts, uploads }` |
| URL state | `src/features/discover/lib/browse-params.ts` | `BrowseView` thêm `'videos'`; parse/serialize `view=videos` |
| Khám phá | `src/features/discover/browse-page.tsx` | `VideosMode` mới; option thứ ba trong `Segmented` (icon `FilmIcon`) |
| i18n | `src/locales/{vi,en}/home.json`, `discover.json` | `recentBroadcasts.heading`, `recommendedVideos.seeAll`, `browse.views.videos`, `browse.videosEmptyTitle` |
| Test | `discover-lib.test.ts`, test mới cho `split-vods.ts` | parse/serialize `view=videos`; tách nguồn |
| E2E | `e2e/m4-discovery.spec.ts` | kiểm tra selector cũ vẫn đúng (`home-videos`, `home-categories`, `browse-*`); thêm một bước chế độ video nếu spec đã đi qua `/browse` |

| Transport | Dùng | Endpoint |
| --- | --- | --- |
| REST qua edge | có (không đổi) | `GET /v1/vods/recommended?limit=24`, `GET /v1/vods?category=&cursor=&limit=24` |

Luồng có thể ảnh hưởng: các khối khác của trang chủ (chung `HomePage`), hai chế độ cũ của `/browse` (chung
`parseBrowseParams`; `addTag()` vẫn chuyển về `view: 'live'`), E2E đang chờ `data-testid="home-videos"`.

## 3. Contract changes

Không có. Dùng nguyên kiểu `Vod`, `VodSource`, `streamsApi.vods()` / `recommendedVods()`.

## 4. Implementation steps

1. `split-vods.ts` + test.
2. Trang chủ: query `recommendedVods(24)`; `RecentBroadcasts` (LIVE, 8) và `RecommendedVideos` (UPLOAD, 8), mỗi khối có
   "Xem tất cả" → `/browse?view=videos`; `PopularCategories` hiện 12.
3. `browse-params.ts`: `'videos'` + test.
4. `browse-page.tsx`: `VideosMode({ group })` theo mẫu `VideosTab` của trang danh mục; option thứ ba.
5. i18n vi/en.
6. `pnpm lint`, `pnpm test`, `pnpm build`; xem tay trên stack demo (trang chủ, `/browse?view=videos`, chọn nhóm).

## 5. Risks

- Trang chủ dài hơn: mỗi khối tối đa 2 hàng, khối rỗng tự ẩn.
- Pill nhóm ở chế độ video bỏ qua video không danh mục — ghi chú trong trạng thái rỗng.

## 6. Validation checklist

- [ ] `pnpm lint` · [ ] `pnpm test` · [ ] `pnpm build`
- [ ] Trang chủ: *Buổi phát gần đây* chỉ có bản ghi, *Video đề xuất* chỉ có video tải lên, 12 danh mục; khối rỗng ẩn
- [ ] `/browse?view=videos`: lưới, tải thêm, chọn nhóm, trạng thái rỗng, lỗi mạng có Thử lại; Back/Forward giữa ba chế độ
- [ ] Hai chế độ cũ của Khám phá và các khối khác của trang chủ không đổi

## 7. Acceptance criteria

- Given có bản ghi buổi phát và video tải lên, When mở trang chủ, Then thấy khối *Buổi phát gần đây* (chỉ bản ghi) và
  *Video đề xuất* (chỉ video tải lên), mỗi khối tối đa 8 mục, và 12 danh mục phổ biến.
- Given có video công khai, When mở `/browse` và chọn *Video & phát lại*, Then thấy lưới mới nhất trước gồm cả hai
  nguồn, URL có `view=videos`, và chọn một nhóm chỉ còn video của các danh mục trong nhóm.
