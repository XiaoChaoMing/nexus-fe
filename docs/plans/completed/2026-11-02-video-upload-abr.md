# Completed — Tải video lên kênh + ABR — Web người dùng (WP9)

| Working Plan | Backend | Ngày |
| --- | --- | --- |
| `docs/plans/working/2026-11-02-video-upload-abr.md` | TSD `../nexuslive-be/docs/plans/technical/2026-11-02-video-upload-abr.md` v1.1, Completed Plan backend cùng basename | 2026-11-05 |

## 1. Đã giao

- **Kiểu dữ liệu và API:**
  - `Vod` / `StudioVod` có thêm `source`, `description`, `publishedAt`, `processing`, `failureReason`, `retryable`.
  - `streamId` và `expiresAt` cho phép `null`; thêm trạng thái `PROCESSING | FAILED`.
  - API mới: phiên tải lên, `retry`, `PATCH` với các trường mới, `?source=`.
- **`src/lib/upload-client.ts`:**
  - Gửi từng phần qua XHR. Mỗi phần thử lại 3 lần; khi gặp 429/503 thì chờ theo `retryAfterSec`.
  - Gặp 401 thì refresh token rồi gửi lại **đúng phần đó**.
  - Mất mạng thì tạm dừng, có mạng lại thì tự tiếp tục. Khi tiếp tục, chỉ gửi những phần còn thiếu.
  - Khi `complete`, xử lý `PARTS_MISSING`, `UPLOAD_EXPIRED`, `UPLOAD_LIMIT_REACHED`. Hủy được, có tốc độ và thời gian còn lại.
- **Studio:**
  - Hộp thoại "Tải video lên" (frame 35): chọn file là bắt đầu tải ngay, form hiện cùng lúc.
  - Thanh tải thu nhỏ `UploadTray` (frame 36).
  - Trang Nội dung (frame 17):
    - Bộ lọc trạng thái và nguồn; hàng "Đang tải X%", "Đang xử lý X%", "Lỗi" + lý do + "Thử lại", "Sẵn sàng".
    - Hỏi lại mỗi 3 giây khi có video đang xử lý.
    - Sửa mô tả, danh mục, 18+; xóa được video `PROCESSING` / `FAILED`.
  - Cảnh báo `beforeunload` khi còn file đang tải.
- **Trang VOD (frame 08):**
  - Nhãn "Video", dòng "Đăng ngày …" và mô tả (link, mốc thời gian); không có dòng hết hạn.
  - Khung "đang xử lý" cho chủ kênh; nút Báo cáo (target `VOD`, ẩn với chủ kênh).
- **Kênh → Videos (frame 04):** lọc Tất cả / Phát trực tiếp / Tải lên; `VodCard` theo `source`.
- **Component:** `components/ui/progress.tsx`, `UploadDropzone`, `UploadTray`, `VideoStatus`, `SourceBadge`.
- **Khác:** i18n vi/en cho studio, vod, discover, home, channel, moderation; E2E `e2e/upload.spec.ts`.

## 2. Lệch so với plan

- Phiên tải mở ngay khi chọn file, với tiêu đề lấy từ tên file. Chi tiết Creator lưu sau được gửi bằng
  `PATCH /v1/studio/vods/{id}` khi `complete` trả `vodId`. Lý do: design yêu cầu "tải ngay".
- Bộ lọc nguồn ở trang kênh nằm trên URL dạng `?tab=videos&source=upload|live`, không theo `?nguon=tai-len` của design.
- Chưa làm: modal "Rời trang" trong app (chỉ có `beforeunload`), nút tải nổi trên mobile, phần dashboard (Đợt 2).
- Copy "Bản xem lại không còn" đổi thành "Video này không còn", vì lỗi 404 giờ dùng cho cả hai loại video.

## 3. Sự cố

- E2E `upload` sai ở 2 chỗ, đã sửa trong spec:
  - Clip thử nhỏ tải xong trước khi test bấm, nên footer hiện "Xong" thay vì "Lưu". Cả hai nút đều lưu chi tiết.
  - Hàng trong Studio render trạng thái hai lần (cột desktop và khối phone, một bản ẩn bằng CSS). Test giờ lọc
    `visible`.
- Vite dev server (v8.3.4) crash (`ECONNABORTED` → thoát `0xC0000409`) khi proxy bị ngắt giữa chừng trong lúc chạy cả bộ
  E2E. Cách xử lý: chạy E2E theo nhóm, mỗi nhóm khởi động server mới.

## 4. Kiểm tra

| Lệnh | Kết quả |
| --- | --- |
| `pnpm typecheck` · `pnpm lint` · `pnpm build` | pass |
| `pnpm test` | 40 file, 415 test pass |
| `playwright test e2e/upload.spec.ts` (stack đầy đủ qua edge, cổng 5180) | 2/2 pass |
| Cả bộ E2E (20 test) | 15 pass; 5 fail không do thay đổi này — chi tiết ở Completed Plan backend §4 |

Chưa kiểm:

- So khớp hình ảnh ở 1440 / 375 px (chỉ đối chiếu text và layout với frame pen.dev).
- Mất mạng thật, 401 giữa chừng trong trình duyệt thật (đã có unit test với XHR giả).
- Render component (vitest chạy môi trường node, không có jsdom).

## 5. Follow-ups

- Modal "Rời trang" trong app, nút tải nổi trên mobile, ô dashboard (design Đợt 2).
- Assert cứng `localhost:5173` trong `guest-modal.spec.ts`.
- E2E `vod-resume` phụ thuộc thời gian (`m2`, `livestream`), fail cả trên bản gốc.
