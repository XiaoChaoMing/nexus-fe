# Rút tiền: vòng đời chi trả — Web người dùng (WP6)

| Track | Trạng thái | Ngày |
| --- | --- | --- |
| Full (cross-repo, phía client của vòng đời chi trả) | Approved (theo Working Plan + TSD backend đã duyệt) | 2026-11-27 |

Hợp đồng do backend sở hữu — không chép lại ở đây:

- Working Plan backend: `../nexuslive-be/docs/plans/working/2026-11-27-payout-settlement.md` (WP6).
- TSD: `../nexuslive-be/docs/plans/technical/2026-11-27-payout-settlement.md` — §3 máy trạng thái, §4.6 REST (trường mới của
  `Payout`, kind sổ cái `PAYOUT_HOLD` / `PAYOUT_REVERSAL`), §4.8 notification `SUBSCRIPTION` + `payload.kind`
  `PAYOUT_PAID | PAYOUT_FAILED | PAYOUT_REJECTED`, §6 mã lỗi (`409 INVALID_STATE` + `details.reason`).

## 1. Task Brief

- **Mục tiêu:** Studio → Thu nhập → Rút tiền hiện đủ 6 trạng thái (nhãn chữ, màu chỉ là phụ); Đã chi trả kèm mã tham chiếu,
  Chi trả thất bại / Bị từ chối kèm lý do; khóa form khi còn yêu cầu mở (Chờ duyệt / Đã duyệt / Đang chi trả); yêu cầu gần
  nhất thất bại / bị từ chối → nút **Rút lại** mở lại form.
- **Trong phạm vi:** kiểu + parser `Payout` / `LedgerKind`; bảng lịch sử + thẻ di động; nhãn sổ cái Giữ tiền rút / Hoàn
  tiền rút; huy hiệu "Đang xử lý" ở Tổng quan (số dư = khả dụng + đang giữ, nhãn cũ vẫn đúng); 3 kind thông báo; i18n vi/en;
  unit test; E2E `payout.spec.ts`; `settleOpenPayouts` thay `approvePendingPayouts` (approve giờ để payout ở `PROCESSING`).
- **Ngoài phạm vi:** trang quản trị (WP7, `nexuslive-admin`), e-mail.

## 2. Kiểm tra

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`.
- E2E `e2e/payout.spec.ts` (request → Chờ duyệt → approve → Đang chi trả → mark-failed → lý do + thông báo + Rút lại →
  request → approve → mark-paid → Đã chi trả + mã; sổ cái hold/reversal) — cần stack backend.
