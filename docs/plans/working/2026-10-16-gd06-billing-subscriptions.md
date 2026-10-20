# GĐ6 — Web người dùng: Subscription & thanh toán (WP7)

| Track | Trạng thái | Ngày |
| --- | --- | --- |
| Full (cross-repo, phía client của GĐ6) | Approved (theo Working Plan + TSD backend đã duyệt 19–20/10) | 2026-10-20 |

Hợp đồng do backend sở hữu — không chép lại ở đây:

- Working Plan backend: `../nexuslive-be/docs/plans/working/2026-10-16-gd06-billing-subscriptions.md` (WP7, WP12, §11 M5).
- TSD v1.1: `../nexuslive-be/docs/plans/technical/2026-10-16-gd06-billing-subscriptions.md` (§5.1–§5.3 kiểu + REST billing,
  §5.6 chat-svc, §5.7 + §6.12 notification-svc, §7 mã lỗi).
- Danh mục API: `../nexuslive-be/docs/api/README.md` §6E (billing), §6B (chat), §6D (thông báo). Mọi body thành công bọc `{data}`;
  `details` của lỗi là chuỗi; form checkout POST **đúng thứ tự** `fields[]`; trang PSP giả `localhost:8098` chỉ có ở dev.
- Spec: NXL-H (Subscription & thanh toán), NXL-B (chat: badge, emote kênh, Subs-only), NXL-E (thông báo), NXL-G2 (Studio Thu nhập).
- Design: brief `docs/design/2026-10-16-design-brief-gd06.md`, outline pen.dev GĐ6 (`design/gd6/*.txt`: Components GĐ6, 03/04, 03h,
  16, 23/23a/24, 28/28b, 29, 30, 31, 32, 33). Frame admin 13g/13h, email 27, trang PSP giả 34 thuộc backend / admin.

## 1. Task Brief

- **Mục tiêu:** web chạy được kịch bản M5: viewer bấm Subscribe → chọn gói → xem lại → phương thức → xác nhận → form ký gửi sang
  cổng (SePay sandbox / PSP giả) → `/checkout/result` (luôn qua "Đang xác nhận") → badge Sub T1 ở tin kế tiếp, emote kênh Tier 1,
  chat được khi Subs-only → `/settings/subscriptions` tắt nhắc gia hạn → `/settings/payments` → Creator thấy doanh thu ở Studio →
  Thu nhập + ô "Doanh thu hôm nay" → gửi yêu cầu rút tiền. Nhánh thất bại hiện đúng lý do + "Thử lại".
- **Trong phạm vi:** nút Subscribe (trang xem, hồ sơ kênh; khách → đăng nhập rồi mở lại modal; kênh của mình → chế độ chỉ xem;
  đã sub / đã hết hạn / đang tải); modal 4 bước + mọi lỗi bước 4 (`ORDER_PENDING` hủy đơn cũ, `TIER_CHANGE`, `MAX_PREPAID`,
  `TIER_INACTIVE`, quá 5 đơn chờ, kênh tạm ngưng, tự subscribe, mất mạng dùng lại cùng `Idempotency-Key`); `/checkout` cho
  mobile + link trực tiếp; `/checkout/redirect` tự submit form; `/checkout/result` (sync + poll 3 s / 2 phút + `payment_updated`,
  13 trạng thái); chat (badge T1–T3, nhóm emote kênh khóa theo `me.emoteTier`, chân picker, CTA Subs-only, dòng `SUB_NEW` /
  `SUB_RENEW`, mở quyền tại chỗ khi `payment_updated`); `/settings/subscriptions`, `/settings/payments`; thông báo loại
  `SUBSCRIPTION` (8 dạng payload) + dòng thứ 9 trong cài đặt; Studio → Thu nhập (Tổng quan, Tier, Sổ cái, Rút tiền) + ô
  Dashboard; `?subscribe=renew` trên hồ sơ kênh; i18n vi + en.
- **Ngoài phạm vi:** trang admin (WP8, `nexuslive-admin`), email (backend), trang `/dev/fake-psp` (backend), Donate, đổi tier khi
  còn hạn, biểu đồ doanh thu.
- **Giả định:** trang Điều khoản chưa có → chữ in đậm thay liên kết (như form đăng ký); khóa Subs-only vẫn do máy chủ báo
  (`CHAT_SUBS_ONLY` ở snapshot / khi gửi) như GĐ3; phương thức trên modal = `GET /v1/checkout/config` + "Chọn trên trang SePay".
- **Không thêm thư viện.**

## 2. Khu vực bị ảnh hưởng

| Khu vực | File / thư mục | Thay đổi |
| --- | --- | --- |
| Mới | `src/features/billing/` | Kiểu, parse, API, logic thuần (tiền, form ký, idempotency, trạng thái nút / kết quả / thẻ tier, lỗi), store modal, nút, modal, các trang checkout / redirect / result / settings |
| Mới | `src/features/studio/monetization/` | Trang Thu nhập 4 tab, ô Dashboard |
| HTTP | `src/lib/api-client.ts`, `src/lib/format.ts` | `apiRequestWithStatus` (201 vs 200 của đơn), định dạng `59.000 ₫`, ngày |
| Chat | `src/features/chat/{types,lib,hooks,components}` | `me.subTier/emoteTier`, emote `channelId/tierRequired`, picker có nhóm kênh + khóa, CTA, dòng Sub, action `subscribed` |
| Thông báo | `src/features/notifications/` | Loại thứ 9 `SUBSCRIPTION`, câu chữ, biểu tượng, ghi chú biên nhận, `payment_updated` trên `user:` |
| Auth | `pending-action.ts`, `run-action.ts`, modal store | Pending action `subscribe` (mobile → `/checkout`) |
| Khung | `router.tsx`, `app-shell.tsx`, `settings-layout.tsx`, `studio-layout.tsx`, `channel-info.tsx`, `profile-page.tsx` | Route, modal toàn cục, 2 tab cài đặt, mục Thu nhập, vị trí nút |
| i18n | `src/locales/{vi,en}/billing.json` + `studio`, `notifications`, `common`, `auth` | Namespace `billing`, `studio.monetization` |
| E2E | `e2e/gd6-helpers.ts`, `m5-subscribe`, `m5-duplicate-ipn`, `m5-failed` | CLI chat / billing, PSP giả qua HTTP |

Luồng cũ có thể vỡ: chat GĐ3–GĐ5 (snapshot / emote thêm trường, picker), hàng nút trang xem + hồ sơ (thêm nút), cài đặt thông
báo (9 dòng), Studio Dashboard (5 ô), pending action, E2E M1–M4.

## 3. Các bước

1. Kiểu + parse + logic thuần (unit test), locale vi / en.
2. Nút Subscribe, modal 4 bước, `/checkout`, `/checkout/redirect`, `/checkout/result`.
3. Chat: emote kênh + khóa, CTA, dòng Sub, `payment_updated`.
4. `/settings/subscriptions`, `/settings/payments`, thông báo `SUBSCRIPTION` + cài đặt.
5. Studio Thu nhập + ô Dashboard.
6. E2E `m5-subscribe`, `m5-duplicate-ipn`, `m5-failed`; chạy lại toàn bộ E2E; chụp 1440 / 375 so với outline.

## 4. Kiểm tra

- [x] `pnpm lint`, `tsc -b`, `vitest`, `pnpm build`.
- [x] Stack cục bộ (`FRESH=1 BILLING_ORDER_TTL=1m … /home/claude/stack/up.sh`, provider `fake`) + E2E mới + toàn bộ E2E cũ.
- [x] Ảnh chụp 1440 / 375 các màn chính so với outline pen.dev.

## 5. Tiêu chí hoàn thành

Theo §11 Working Plan backend (phần web): modal có 3 tier 59.000 / 119.000 / 299.000 ₫, chủ kênh chỉ xem; form gửi đúng thứ tự
`fields[]`; trang kết quả Thành công ≤ 5 s sau IPN; tin kế tiếp có badge Sub T1, emote Tier 1 hiện, chat được khi Subs-only;
IPN trùng → một dòng giao dịch, một system message; hủy / lỗi / hết hạn → đúng câu lý do + "Thử lại"; Studio: gộp 59.000, phí
2.950, thực nhận 56.050, rút tiền dưới mức / vượt số dư bị chặn, yêu cầu hợp lệ → "Chờ duyệt".
