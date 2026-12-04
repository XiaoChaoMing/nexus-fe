# Completed — Trang chủ: carousel stream nổi bật và hàng trượt danh mục

Working Plan: [`../working/2026-11-29-home-carousels.md`](../working/2026-11-29-home-carousels.md) (Approved 2026-11-29).

## 1. Delivered

- **Carousel stream nổi bật** (`src/features/home/components/featured-carousel.tsx`), thay hero một buổi phát:
  - `featuredSlides()` (`src/features/home/lib/featured.ts`): tối đa 5 thẻ — buổi phát đang live theo thứ tự
    `/v1/streams/recommended`, bù bằng bản ghi gần đây (nguồn LIVE của `/v1/vods/recommended`).
  - Từ 768 px: thẻ giữa theo bố cục hero; hai thẻ kề thu nhỏ 80 %, mờ 45 %, lệch hai bên phía sau; các thẻ khác ẩn.
    Vị trí qua biến CSS (`translate`/`scale`/`opacity`/`z-index`), chuyển động 500 ms.
  - Nút trước/sau, chấm vị trí (`aria-current`), phím ←/→, tự chuyển 8 s; dừng khi rê chuột, khi focus bên trong, khi
    tab ẩn, và tắt với `prefers-reduced-motion`. `aria-roledescription` carousel/slide; thẻ không hiển thị có `inert`.
  - Dưới 768 px: chỉ thẻ đang chọn, vuốt ngang ≥ 40 px để chuyển, có chấm, không có nút.
  - Một thẻ → như hero cũ; không thẻ nào → `NobodyLive`.
  - `HeroSlide` (`home-hero.tsx`) hiển thị cả buổi live và bản ghi (nhãn *Xem lại*, nút *Xem* → `/vod/:id`, dòng
    "Phát … trước"); `HomeHero` giữ nguyên cho trường hợp một buổi. `home-hero` / `hero-watch` chỉ nằm trên thẻ đang
    hiển thị.
  - *Kênh trực tiếp đề xuất* bỏ các buổi live đã nằm trong carousel.
- **Danh mục phổ biến**: một hàng cuộn ngang `ScrollRow` (`src/components/ui/scroll-row.tsx`, mới, dùng chung),
  snap, nút trái/phải chỉ trên thiết bị có con trỏ (`pointer-fine`) và ẩn ở hai đầu; hiện toàn bộ danh mục (khoảng 6
  thẻ một màn hình ở `xl`).
- **Video đề xuất**: 12 video tải lên (3 hàng).
- i18n vi/en: `hero.replay`, `carousel.label/prev/next/goTo`, `popularCategories.prev/next`.

## 2. Deviations from the plan

- Carousel trên mobile không dùng `ScrollRow` như dự kiến mà hiển thị một thẻ và nhận cử chỉ vuốt: giữ đúng một
  phần tử `home-hero` trong DOM cho E2E (helper `openStream` lọc `home-hero` theo tiêu đề rồi bấm `hero-watch`).
- Không có nút bấm trên thẻ bên cạnh để đưa vào giữa (thẻ bên `inert`); dùng nút trước/sau đặt ở hai mép.

## 3. Issues encountered

- Không có.

## 4. Validation

| Command | Result |
| --- | --- |
| `pnpm lint` (oxlint) | pass, không cảnh báo |
| `pnpm typecheck` (`tsc -b`) | pass |
| `pnpm test` | pass — 46 file, 487 ca (thêm 2 ca `featuredSlides` trong `featured.test.ts`) |
| `pnpm build` | pass |
| `pnpm e2e` | không chạy — cần stack E2E sạch; đang dùng stack demo |

| Kiểm tra tay (Chrome, stack demo) | Kết quả |
| --- | --- |
| Carousel 5 thẻ (2 live + 3 bản ghi), thẻ giữa + hai thẻ bên mờ | pass |
| Nút "tiếp": 4 → 0 → 1 → 2, tiêu đề thẻ giữa đổi đúng; chấm theo vị trí | pass |
| Đúng một `home-hero` và một `hero-watch` trong DOM | pass |
| Danh mục: một hàng 24 thẻ, nút phải hiện, nút trái ẩn ở đầu hàng | pass |
| Video đề xuất 12 thẻ | pass |
| Khung 390 px (iframe cùng origin): chỉ thẻ đang chọn hiển thị, có chấm, không cuộn ngang trang | pass |

Not tested: cử chỉ vuốt trên thiết bị cảm ứng thật; tự chuyển 8 s chỉ quan sát gián tiếp (thẻ đã đổi khi mở lại sau
vài giây), không đo; phím ←/→.

## 5. Follow-ups

- Phát video xem trước (HLS, tắt tiếng) trong thẻ giữa như các nền tảng livestream lớn — ngoài phạm vi, cần cân nhắc
  băng thông.
- Khi có nhiều buổi live hơn, *Kênh trực tiếp đề xuất* sẽ hiện lại các buổi không nằm trong carousel.
