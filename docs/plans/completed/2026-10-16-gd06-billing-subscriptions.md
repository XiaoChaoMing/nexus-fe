# Completed — GĐ6 Web người dùng: Subscription & thanh toán (WP7)

Working Plan: `docs/plans/working/2026-10-16-gd06-billing-subscriptions.md`. Hợp đồng: TSD backend v1.1
`../nexuslive-be/docs/plans/technical/2026-10-16-gd06-billing-subscriptions.md`, API catalog §6E / §6B / §6D.

## 1. Đã giao

- **`features/billing`** (mới): kiểu theo TSD §5.1, parse phòng thủ (tiền `int64`, `details` là chuỗi), API billing; logic thuần
  có unit test: định dạng `59.000 ₫` / `59,000 ₫` / `−20.000 ₫` / `+56.050 ₫`, phí 5 % làm tròn xuống, nhập số tiền có dấu chấm,
  form ký (giữ nguyên thứ tự `fields[]`, `signature` cuối, chỉ `https` hoặc PSP giả `localhost` khi dev), `Idempotency-Key` theo
  body (bấm lại sau mất mạng → cùng đơn), trạng thái nút (BR-H12), thẻ tier, kết quả 13 trạng thái, khóa emote
  (`tierRequired > emoteTier`), ánh xạ lỗi tạo đơn / rút tiền, sổ cái, form rút tiền.
- **Nút Subscribe** (Secondary, sau Follow) trên trang xem (desktop / tablet / hàng nút mobile 44px) và hồ sơ kênh; skeleton khi
  đang tải; Sub T1–T3 + tooltip hết hạn / nhắc gia hạn; "Subscribe lại"; "Tier của kênh" (chủ kênh); khách → modal đăng nhập
  ("Đăng nhập để subscribe kênh") rồi mở lại modal (`pendingAction = subscribe`, mobile → `/checkout`).
- **Modal 4 bước** (720px, Esc / × khóa khi đang gửi) + **`/checkout?tierId=` / `?channel=`** (28b, stepper rút gọn, nút dính
  đáy): tier mặc định chọn sẵn, đang dùng / khóa / tạm ngưng, chỉ bật Tier 1, chủ kênh chỉ xem + "Sửa mô tả trong Studio", kênh
  tạm ngưng, lỗi tải; Xem lại (biến thể gia hạn `cũ → mới`); phương thức từ `GET /v1/checkout/config` + "Chọn trên trang SePay";
  Xác nhận với checkbox; mọi lỗi bước 4 (mất mạng, `ORDER_PENDING` → hộp thoại "Hủy đơn cũ và tiếp tục", `TIER_CHANGE`,
  `MAX_PREPAID`, `TIER_INACTIVE` → "Chọn lại", 5 đơn chờ → link lịch sử, kênh tạm ngưng, tự subscribe, lỗi khác).
- **`/checkout/redirect`** (29): form ẩn tự POST sau lần vẽ đầu (an toàn với StrictMode), nút dự phòng sau 3 s, banner "Bạn có
  một thanh toán Tier N đang chờ" khi máy chủ trả `200` đơn cũ, lỗi + "Thử lại" (ký lại đơn đang chờ) / "Quay lại kênh".
- **`/checkout/result`** (30): luôn vào "Đang xác nhận" (đồng hồ), `sync` một lần với `r`, poll 3 s tối đa 2 phút + realtime
  `payment_updated` trên `user:`; Chờ lâu, Thành công (mua mới / gia hạn, "Badge và emote đã mở khóa"), 5 lý do thất bại + "Thử
  lại" (mở modal ở Phương thức với tier cũ), lệch số tiền (mã đơn lớn, không Thử lại), Đang xem xét, giao dịch bị hủy, không tìm
  thấy, lỗi tải.
- **Chat**: `me.subTier` / `me.emoteTier`; emote `channelId` / `tierRequired` (`GET /v1/chat/emotes?channelId=`); nhóm "EMOTE KÊNH ·
  {kênh}" trước nhóm chung, ô khóa mờ + ổ khóa + "Dành cho Sub Tier N", không chèn được; chân picker "Subscribe để dùng emote
  kênh" + Subscribe / "Xem các tier"; mã emote khóa gõ tay hiện như chữ (cả dòng lạc quan); Subs-only → nút Subscribe trong ô
  nhập; dòng `SUB_NEW` / `SUB_RENEW` có sao, tên đậm, theo ngôn ngữ người xem; `payment_updated` cho kênh đang mở → mở Subs-only,
  emote, badge ngay (không tải lại).
- **`/settings/subscriptions`** (31) và **`/settings/payments`** (32), 2 tab mới trong khung cài đặt: Đang hiệu lực / Đã hết hạn,
  Badge/Sub Status (sắp hết hạn → "Gia hạn" Primary), tắt nhắc gia hạn bằng Modal thường (có `Idempotency-Key`), bật lại không
  hỏi, "Gia hạn" → modal ở Xem lại; bảng giao dịch (thời điểm, kênh, gói Mua mới / Gia hạn, phương thức, số tiền, trạng thái, mã
  đơn + sao chép), mở dòng xem chi tiết + lý do, hủy đơn đang chờ, "Tải thêm" / "Đã hiện tất cả.", thẻ trên mobile.
- **Thông báo**: `SUBSCRIPTION` là loại thứ 9 (cài đặt đủ 9 dòng + ghi chú "Email biên nhận … luôn được gửi"); 8 dạng payload →
  câu chữ vi / en + biểu tượng (avatar kênh + sao, ô cảnh báo, ô đỏ, người mua); link máy chủ (`/{handle}?subscribe=renew` mở modal
  ở Xem lại, `/settings/payments`, `/studio/monetization`).
- **Studio → Thu nhập** `/studio/monetization` (`?tab=`): Tổng quan (Số dư khả dụng + "Rút tiền", khối subscriber theo tier có
  thanh tỉ lệ, 4 ô tiền, dòng công thức, số dư âm, chờ duyệt, rỗng + "Sao chép liên kết kênh", lỗi riêng), Tier (bật / tắt Tier
  2–3 lưu ngay có hỏi khi còn subscriber, Tier 1 "Bắt buộc", mô tả ≤ 200 + Save Bar, emote mở khóa chỉ xem), Sổ cái (± màu, tham
  chiếu mã đơn / `#PO-…`), Rút tiền (số tiền tự thêm dấu chấm, "Rút toàn bộ", 12 ngân hàng, tên tự IN HOA không dấu, xác nhận, chưa
  đủ số dư, đang chờ duyệt, số dư âm, kênh tạm ngưng, lịch sử); ô "Doanh thu hôm nay" thứ 5 trên Dashboard (lỗi riêng ô).
- **E2E**: `e2e/gd6-helpers.ts`, `m5-subscribe`, `m5-duplicate-ipn`, `m5-failed`; `m4-creator` chịu được end-cooldown của spec
  trước (thử lại sau 31 s như `goLive` của GĐ5).

## 2. Lệch so với design / kế hoạch

- "Điều khoản sử dụng" là chữ đậm, không phải liên kết (chưa có trang Điều khoản — giống form đăng ký).
- Khóa Subs-only vẫn do máy chủ báo (snapshot / `CHAT_SUBS_ONLY` khi gửi) như GĐ3: bật chế độ giữa chừng, người chưa sub thấy ô
  khóa sau tin đầu bị từ chối.
- Mobile: chi tiết giao dịch mở ngay trong thẻ (không bottom sheet); menu ⋯ của subscription là dropdown (không bottom sheet).
- Bảng Lịch sử giao dịch bỏ cột mũi tên riêng (nút mở nằm ở ô Thời điểm) để vừa 7 cột cạnh sidebar ứng dụng ở 1440.
- Rút tiền: form và Lịch sử yêu cầu xếp dọc dưới 1536px (cạnh nhau từ `2xl`) vì có thêm sidebar ứng dụng + Studio nav.
- Đích bấm thông báo dùng `link` của máy chủ (trang kênh / lịch sử / Studio) thay vì mở modal trực tiếp; chỉ link nhắc gia hạn
  (`?subscribe=renew`) mở modal ở Xem lại.
- Trang `/checkout/redirect`, `/checkout`, kết quả và 2 trang cài đặt tải lười (giữ chunk chính ~469 kB).

## 3. Vấn đề gặp

- chat-svc cache danh sách emote 1 phút **mỗi instance**: helper E2E chờ tới khi 6 lần hỏi liên tiếp đều có emote kênh.
- `m4-creator` hỏng khi chạy sau `m3` (stream vừa kết thúc → `refusing publish` do end-cooldown) — lỗi thời gian có sẵn của spec,
  đã thêm thử lại.
- Không phát hiện lỗi backend: luồng fake PSP, `sync`, `payment_updated`, IPN trùng (`dev-ipn replay ×2` → `200` ×2, 1 dòng), hết
  hạn với `BILLING_ORDER_TTL=1m` đều đúng hợp đồng.

## 4. Kiểm tra

| Lệnh | Kết quả |
| --- | --- |
| `pnpm lint` (oxlint) | pass, 0 cảnh báo |
| `tsc -b` | pass |
| `pnpm test` (vitest) | 37 file, 387 test pass (mới: `billing-lib`, `chat-sub`, `subscription`) |
| `pnpm build` | pass |
| `FRESH=1 BILLING_ORDER_TTL=1m BILLING_RECONCILE_AFTER=20s BILLING_RECONCILE_INTERVAL=20s /home/claude/stack/up.sh` + Vite (`VITE_DEV_GATEWAY_URL=http://localhost:8080`) | 10 healthz 200 |
| `npx playwright test e2e/m5-*.spec.ts` | 3 pass (Thành công hiện 0,7–1,4 s sau khi về trang kết quả) |
| `npx playwright test` (toàn bộ, 18 test) | lần 1: 16/18 (m4-creator end-cooldown, m5-subscribe đọc ô đang skeleton — đã sửa); lần 2: 17/18 (m4-creator, trước khi sửa); lần 3: 18/18 |

Biến môi trường E2E cho stack cục bộ: `E2E_CHAT_CLI`, `E2E_BILLING_CLI` (tiền tố lệnh CLI chat / billing; mặc định `docker compose
… exec -T chat chat` / `… billing billing`), `E2E_BILLING_SQL` (lệnh chạy một câu SQL trên `nxl_billing`, để `dev-ipn replay` dùng
đúng giao dịch; không có thì dùng `dev-ipn synth`). Phần hết hạn của `m5-failed` chỉ chạy khi `orderTtlSec ≤ 180`.

Ảnh 1440 / 375 đã so với outline: modal 4 bước, chủ kênh, đang subscribe, `/checkout` mobile, kết quả, 2 trang cài đặt, cài đặt
thông báo 9 dòng, Studio Thu nhập 4 tab + Dashboard 5 ô, thông báo `SUBSCRIPTION`.

Chưa kiểm: SePay sandbox thật (cần credential, WP9 làm tay); ảnh chat 375 (bottom sheet emote) chỉ kiểm qua logic + desktop E2E.

## 5. Việc tiếp theo

- Trang Điều khoản để liên kết ở bước Xác nhận.
- Bottom sheet chi tiết giao dịch / ⋯ subscription trên mobile nếu design yêu cầu chặt.
