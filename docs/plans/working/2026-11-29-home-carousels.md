# Trang chủ: carousel stream nổi bật và hàng trượt danh mục — Web

| Track | Trạng thái | Ngày |
| --- | --- | --- |
| Standard (chỉ client, không đổi hợp đồng API) | **Approved** (2026-11-29) | 2026-11-29 |

Tiếp nối [`2026-11-29-browse-videos.md`](2026-11-29-browse-videos.md) (trang chủ đã có *Buổi phát gần đây* và
*Video đề xuất*).

## 1. Task Brief

- **Mục tiêu:** trang chủ gọn mà nhiều nội dung hơn: hero một buổi phát thành **carousel stream nổi bật**; *Danh mục
  phổ biến* từ lưới 2 hàng thành **một hàng trượt ngang**, nhường chỗ cho thêm video.
- **Trong phạm vi:**
  - **Carousel nổi bật** (thay `HomeHero` ở đầu trang):
    - Tối đa 5 mục: các buổi phát đang live (thứ tự của `/v1/streams/recommended`, như hero hiện nay), nếu chưa đủ 5
      thì bù bằng bản ghi buổi phát gần đây (nguồn LIVE của `/v1/vods/recommended`), có nhãn *Xem lại*, nút *Xem* tới
      `/vod/:id`.
    - Desktop (≥ 768 px): thẻ giữa lớn theo bố cục hero hiện tại; thẻ trước/sau nhỏ hơn, mờ, lệch hai bên phía sau
      (scale + opacity, chuyển động CSS); bấm thẻ bên cạnh để đưa vào giữa.
    - Nút trước/sau, chấm vị trí (`aria-current`), phím ←/→ khi carousel đang được focus, tự chuyển sau 8 s, dừng khi
      rê chuột / focus bên trong / tab ẩn, tôn trọng `prefers-reduced-motion` (không tự chuyển, không animation).
    - Mobile: hàng cuộn ngang `snap` từng thẻ, không tự chuyển.
    - Chỉ một mục thì hiển thị như hero cũ, không có nút; không có gì thì giữ `NobodyLive`.
    - *Kênh trực tiếp đề xuất* bỏ các buổi đã nằm trong carousel (như hiện nay bỏ hero).
  - **Danh mục phổ biến:** một hàng cuộn ngang `snap`, thẻ rộng cố định, nút trái/phải (ẩn ở đầu/cuối hàng, ẩn trên
    màn cảm ứng), hiện toàn bộ danh mục (đã sắp theo lượt xem) thay vì 12.
  - **Video đề xuất:** 12 video tải lên (3 hàng) thay vì 8.
  - Thành phần dùng chung `ScrollRow` (hàng cuộn ngang có nút) trong `src/components/` để carousel mobile và danh mục
    dùng lại.
- **Ngoài phạm vi:** tự phát video xem trước trong thẻ giữa (hiện dùng ảnh thumbnail làm mới định kỳ như hero cũ —
  phát HLS ngay trên trang chủ là task riêng vì tốn băng thông và CPU); thêm thư viện carousel.
- **Giả định:** không thêm dependency (CSS + React state); `Thumbnail`, `ChannelAvatar`, `FollowButton`, `ShareButton`,
  `VodCard` dùng nguyên.
- **Câu hỏi mở:** không.

## 2. Impacted areas

| Lớp | Tệp | Thay đổi |
| --- | --- | --- |
| UI chung | `src/components/ui/scroll-row.tsx` (mới) | hàng cuộn ngang snap + nút trái/phải |
| Trang chủ | `src/features/home/components/featured-carousel.tsx` (mới) | carousel; dùng lại phần nội dung của `HomeHero` |
| Trang chủ | `src/features/home/components/home-hero.tsx` | tách phần nội dung thẻ (`HeroSlide`) để carousel dùng; thêm biến thể bản ghi |
| Hàm thuần | `src/features/home/lib/featured.ts` | `featuredSlides(streams, broadcasts, max)` |
| Trang | `src/app/home-page.tsx` | dùng carousel; danh mục dạng `ScrollRow`; video đề xuất 12 |
| i18n | `src/locales/{vi,en}/home.json` | `carousel.prev`, `carousel.next`, `carousel.goTo`, `hero.replay`, `categories.prev/next` |
| Test | `featured.test.ts` | ca cho `featuredSlides` |

Luồng có thể ảnh hưởng: `data-testid="home-hero"` / `hero-watch` mà E2E dùng (giữ nguyên trên thẻ giữa),
`NobodyLive`, *Kênh trực tiếp đề xuất*, khối danh mục (`home-categories`).

## 3. Contract changes

Không có.

## 4. Implementation steps

1. `featuredSlides()` + test.
2. Tách `HeroSlide` khỏi `HomeHero` (giữ testid), thêm biến thể bản ghi.
3. `FeaturedCarousel` (desktop xếp chồng, mobile `ScrollRow`), điều khiển, tự chuyển, a11y.
4. `ScrollRow` và danh mục; video đề xuất 12.
5. i18n; `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`; xem tay trên Chrome (desktop + khung hẹp).

## 5. Risks

- Hero đang là mục E2E dùng: giữ `home-hero` / `hero-watch` trên thẻ giữa.
- Tự chuyển gây khó chịu: dừng khi tương tác, tắt với `prefers-reduced-motion`.

## 6. Validation checklist

- [ ] `pnpm lint` · [ ] `pnpm typecheck` · [ ] `pnpm test` · [ ] `pnpm build`
- [ ] Carousel: nút, chấm, phím, bấm thẻ bên, tự chuyển và dừng khi rê chuột; 1 mục; không có mục
- [ ] Danh mục: cuộn ngang, nút ẩn ở hai đầu; video đề xuất 12
- [ ] Khung hẹp (mobile): carousel vuốt từng thẻ, danh mục cuộn ngang

## 7. Acceptance criteria

- Given có ≥ 2 buổi phát đang live hoặc bản ghi gần đây, When mở trang chủ, Then thấy carousel tối đa 5 thẻ, thẻ giữa
  có nút *Xem* đúng đích (live hoặc `/vod/:id`), chuyển được bằng nút / chấm / phím, tự chuyển sau 8 s khi không tương tác.
- Given có nhiều danh mục, When xem *Danh mục phổ biến*, Then là một hàng cuộn ngang có nút trái/phải.
