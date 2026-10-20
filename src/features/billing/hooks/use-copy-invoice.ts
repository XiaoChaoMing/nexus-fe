import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

/** Copies an order number with the "Đã sao chép mã đơn" toast. */
export function useCopyInvoice() {
  const { t } = useTranslation('billing')

  return (invoice: string) => {
    void navigator.clipboard
      ?.writeText(invoice)
      .then(() => toast.success(t('summary.copied'), { id: 'copy-invoice' }))
      .catch(() => undefined)
  }
}
