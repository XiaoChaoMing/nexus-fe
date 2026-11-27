# Tải video lên kênh + ABR — Web người dùng (WP9)

| Track | Trạng thái | Ngày |
| --- | --- | --- |
| Full (cross-repo, phía client của tính năng tải video lên) | Approved (theo Working Plan + TSD backend đã duyệt 04/11) | 2026-11-04 |

Hợp đồng do backend sở hữu — không chép lại ở đây:

- Working Plan backend: `../nexuslive-be/docs/plans/working/2026-11-02-video-upload-abr.md` (WP9, §4 mã lỗi, §10 UP-Q1…Q12,
  §11 tiêu chí).
- TSD: `../nexuslive-be/docs/plans/technical/2026-11-02-video-upload-abr.md` — §4.2 REST (`/v1/studio/uploads*`,
  `StudioVOD`, `VOD`, `PATCH`/`DELETE`/`retry` VOD, `source=LIVE|UPLOAD`), §6 mã lỗi, §7.1 máy trạng thái, §4.8 report
  target `VOD`. Mọi body thành công bọc `{data}`; `partSize`/`partCount` lấy từ máy chủ, phần cuối =
  `sizeBytes − (partCount−1)·partSize`.
- Design: brief `docs/design/2026-11-02-design-brief-video-upload.md`; pen.dev Đợt 1 — `Components — Tải video`, 17 (Có video
  tải lên · Trạng thái · /375), 35 (Chọn file · Lỗi chọn file · Đang tải · Đang tải — Trạng thái · Đã gửi), 36 (Tải lên thu
  nhỏ), 08 (Trang xem — Video tải lên · Trạng thái), 04 (Video · Tất cả · Trạng thái), khung "Bàn giao — Đợt 1".

## 1. Task Brief

- **Mục tiêu:** Creator vào Studio → Nội dung → **Tải video lên**, chọn / thả một file (MP4 · MOV · MKV · WebM, ≤ 2 GiB), việc
  tải bắt đầu ngay; điền tiêu đề (lấy sẵn từ tên file), mô tả, danh mục, 18+, hiển thị; thấy %, dung lượng, tốc độ, thời gian
  còn lại; đóng hộp thoại thì việc tải chạy tiếp ở thanh tải thu nhỏ; mất mạng thì tự tải tiếp phần thiếu. Bảng Nội dung hiện
  Đang tải X% / Đang xử lý X% (hỏi lại 3 s) / Lỗi + lý do (+ Thử lại) / Sẵn sàng. Người xem thấy nhãn "Video", "Đăng ngày …",
  mô tả, không có dòng hết hạn; tab Video của kênh lọc Tất cả / Phát trực tiếp / Tải lên.
- **Trong phạm vi:**
  - Kiểu `Vod` / `StudioVod` mới (`source`, `description`, `publishedAt`, `processing`, `failureReason`, `retryable`;
    `streamId`, `expiresAt` nullable; `PROCESSING | FAILED`) và rà mọi chỗ coi hai trường đó luôn có.
  - `src/lib/upload-client.ts`: gửi tuần tự từng phần bằng `XMLHttpRequest`, thử lại 3 lần (backoff 1 / 2 / 4 s), tiếp tục
    bằng `GET` phiên (chỉ gửi phần thiếu), 401 → refresh rồi gửi lại **chỉ phần đó**, hủy, % + tốc độ, `complete` (409
    `PARTS_MISSING` → gửi phần thiếu rồi hoàn tất lại), 410 / 413 / 422 / 429 / 503; mất mạng → tạm dừng, có mạng → tự chạy.
  - Store tải lên (Zustand, sống qua đổi route) + cảnh báo `beforeunload` khi đang tải.
  - Studio → Nội dung: nút ở header, chip Đang xử lý (n) / Lỗi (n), lọc nguồn, cột Loại + Trạng thái, dòng đang tải cục bộ,
    hỏi lại 3 s khi có `PROCESSING`, toast khi Sẵn sàng, Thử lại, sửa thông tin video tải lên (drawer), xóa video
    `PROCESSING`/`FAILED`, câu rỗng mới.
  - Hộp thoại tải lên (`UploadDropzone`, form chi tiết, `Progress`), `UploadTray` trong khung Studio.
  - Trang VOD (nhãn, ngày đăng, mô tả "Xem thêm", bỏ dòng hết hạn, nút Báo cáo target `VOD`), `VodCard` / thẻ Tiếp tục xem
    theo nguồn, tab Video của kênh có lọc nguồn, ô Tổng quan "Video trên kênh".
  - i18n vi + en; unit test; E2E theo mẫu sẵn có.
- **Ngoài phạm vi:** admin (WP10), Đợt 2 S6 (khối "Đang xử lý" ở Tổng quan), mốc thời gian nhảy tới vị trí (P1), tải tiếp sau
  khi đóng tab, nhiều file một lần, ảnh thumbnail tự chọn.
- **Giả định:**
  - Phiên tải tạo ngay khi chọn file với tiêu đề lấy từ tên file và mặc định (Công khai, không danh mục, không 18+). Thông tin
    người dùng "Lưu" (hoặc đóng hộp thoại khi hợp lệ) được gửi bằng `PATCH /v1/studio/vods/{id}` khi đã có `vodId` (TSD cho
    sửa khi `PROCESSING`).
  - `complete` trả `202` có body → upload-client tự đọc (không qua `apiRequest`, vốn bỏ body của 202).
  - Lọc nguồn trên trang kênh giữ trong URL dạng `?tab=videos&source=upload|live` (design ghi `?nguon=tai-len`; giữ tên tham số
    tiếng Anh như `tab`).
- **Không thêm thư viện.**

## 2. Khu vực bị ảnh hưởng

| Khu vực | File / thư mục | Thay đổi |
| --- | --- | --- |
| Mới | `src/lib/upload-client.ts`, `src/components/ui/progress.tsx` | Client tải theo phần; thanh tiến trình |
| Mới | `src/features/studio/upload/` | Kiểu phiên, kiểm file / định dạng số, store, `UploadDropzone`, hộp thoại, `UploadTray` |
| Studio | `content-page.tsx`, `studio-layout.tsx`, `api.ts`, `types.ts`, `hooks/use-studio-data.ts`, `components/vod-edit-sheet.tsx`, `dashboard-page.tsx` | Bộ lọc, trạng thái, hỏi lại, sửa / thử lại / xóa, tray |
| Người xem | `features/streams/{types,api}`, `features/vod/vod-page.tsx`, `features/discover/components/vod-card.tsx`, `features/home/components/continue-card.tsx`, `features/channels/profile-page.tsx` | Nguồn video, nhãn, mô tả, lọc nguồn |
| Báo cáo | `features/moderation/{types,api,components,stores}` | Target `VOD` |
| HTTP | `src/lib/api-client.ts` | Cho upload-client dùng chung token + refresh |
| i18n | `src/locales/{vi,en}/{studio,vod,discover,home,channel,moderation}.json` | `studio.upload.*`, `studio.content.*`, `vod.*` |
| E2E | `e2e/upload.spec.ts` | Tải file mp4 sinh bằng ffmpeg → Đang xử lý → Sẵn sàng → trang xem |

Luồng cũ có thể vỡ: Studio → Nội dung (bản xem lại: đổi tên, ẩn, xóa, hết hạn), trang VOD bản xem lại (dòng hết hạn, tiếp
tục xem), thẻ VOD ở trang chủ / danh mục / kênh, menu báo cáo trang kênh / trang xem, E2E M2 / M4.

## 3. Các bước

1. Kiểu + logic thuần (upload-client, kiểm file, định dạng dung lượng / tốc độ, map lỗi) + unit test, locale vi / en.
2. Store + `Progress`, `UploadDropzone`, hộp thoại, `UploadTray`, `beforeunload`.
3. Studio → Nội dung (lọc, trạng thái, hỏi lại, thử lại, sửa, xóa, rỗng).
4. Trang VOD, `VodCard`, thẻ Tiếp tục xem, tab Video, báo cáo `VOD`.
5. E2E `upload.spec.ts`; chạy lại E2E cũ khi stack backend sẵn sàng.

## 4. Kiểm tra

- [ ] `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`.
- [ ] Stack cục bộ (`make nxl-up-all`) + `pnpm e2e` (spec mới + toàn bộ spec cũ) — do người điều phối chạy khi backend xong.
- [ ] Tắt mạng giữa lúc tải (DevTools Offline) → "Mất kết nối, đang thử lại…" → bật lại → chạy tiếp, không về 0%.
- [ ] Ảnh chụp 1440 / 375 so với frame 17, 35, 36, 08, 04.

## 5. Tiêu chí hoàn thành

Theo §11 Working Plan backend (phần web): thanh tiến độ tới 100% → dòng "Đang xử lý X%" → "Sẵn sàng" + toast; `/vod/:id` có
nhãn "Video", "Đăng ngày …", mô tả, menu chất lượng Tự động / 720p / 480p / 360p; mất mạng 20 s ở 40% → tự gửi tiếp phần thiếu,
không bắt đầu lại; file `.avi` / > 2 GiB bị chặn trước khi gửi byte nào; video lỗi hiện đúng câu lý do, lỗi tạm có "Thử lại".
