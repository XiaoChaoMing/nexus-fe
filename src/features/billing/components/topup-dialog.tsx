import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Callout, ConfirmBox, MethodStep } from '@/features/billing/components/checkout-flow'
import { NoteInline, SummaryRow } from '@/features/billing/components/parts'
import { useTopupFlow, type TopupFlow } from '@/features/billing/hooks/use-topup-flow'
import { parseAmountInput } from '@/features/billing/lib/money'
import { TOPUP_MAX, TOPUP_MIN, TOPUP_PRESETS } from '@/features/billing/lib/wallet'
import { currentLocale } from '@/i18n'
import { formatVnd } from '@/lib/format'
import { cn } from '@/lib/utils'

function AmountStep({ flow }: { flow: TopupFlow }) {
  const { t } = useTranslation('billing')
  const id = useId()
  const [text, setText] = useState(() => (flow.amount === null ? '' : parseAmountInput(String(flow.amount), currentLocale()).text))
  const [touched, setTouched] = useState(false)
  const preset = TOPUP_PRESETS.find((p) => p === flow.amount) ?? null
  const showError = touched && flow.amountError !== null
  const pick = (v: number) => {
    flow.setAmount(v)
    setText(parseAmountInput(String(v), currentLocale()).text)
  }

  return (
    <div className="flex flex-col gap-4" data-testid="topup-amount-step">
      <div role="radiogroup" aria-label={t('topup.presets')} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {TOPUP_PRESETS.map((v) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={preset === v}
            onClick={() => pick(v)}
            className={cn(
              'h-12 rounded-lg bg-surface text-body-md font-semibold text-foreground tabular-nums outline-1 outline-border hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring',
              preset === v && 'outline-2 outline-primary',
            )}
            data-testid={`topup-preset-${v}`}
          >
            {formatVnd(v)}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={id}>{t('topup.custom')}</Label>
        <div className="relative">
          <Input
            id={id}
            inputMode="numeric"
            autoComplete="off"
            value={text}
            aria-invalid={showError ? true : undefined}
            aria-describedby={`${id}-hint`}
            onChange={(e) => {
              const next = parseAmountInput(e.target.value, currentLocale())
              setText(next.text)
              flow.setAmount(next.value)
            }}
            onBlur={() => setTouched(true)}
            className="pr-8 tabular-nums"
            data-testid="topup-amount"
          />
          <span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-body-md text-muted-foreground" aria-hidden>
            ₫
          </span>
        </div>
        <p id={`${id}-hint`} role={showError ? 'alert' : undefined} className={cn('text-label-sm font-normal', showError ? 'text-destructive-text' : 'text-muted-foreground')}>
          {showError && flow.amountError === 'required'
            ? t('topup.errors.required')
            : t('topup.range', { min: formatVnd(TOPUP_MIN), max: formatVnd(TOPUP_MAX) })}
        </p>
      </div>
      <NoteInline warning>{t('topup.noWithdraw')}</NoteInline>
    </div>
  )
}

function TopupCallout({ flow }: { flow: TopupFlow }) {
  const { t } = useTranslation('billing')
  const e = flow.error
  if (!e) return null
  if (e.kind === 'network') return <Callout tone="warning">{t('confirm.errors.network')}</Callout>
  if (e.kind === 'tooManyPending') {
    return (
      <Callout
        tone="warning"
        action={
          <Link to="/settings/payments" className="text-label-md font-semibold text-warning hover:underline">
            {t('confirm.errors.openPayments')}
          </Link>
        }
      >
        {t('confirm.errors.tooManyPending', { count: e.limit })}
      </Callout>
    )
  }

  return <Callout tone="warning">{t('confirm.errors.other')}</Callout>
}

function TopupBody({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('billing')
  const flow = useTopupFlow({ onLeave: onClose })
  const amount = flow.amount ?? 0
  const label = flow.primary.label === 'pay' ? t('modal.pay', { amount: formatVnd(amount) }) : t('modal.continue')

  return (
    <DialogContent
      showCloseButton={false}
      className="flex max-h-[85vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-140"
      onEscapeKeyDown={(e) => flow.busy && e.preventDefault()}
      onInteractOutside={(e) => flow.busy && e.preventDefault()}
      data-testid="topup-dialog"
    >
      <div className="flex items-center gap-3 pt-5 pr-4 pl-6">
        <DialogTitle className="min-w-0 flex-1 truncate font-heading text-[20px] leading-7 font-semibold">{t('topup.title')}</DialogTitle>
        <button
          type="button"
          onClick={onClose}
          disabled={flow.busy}
          aria-label={t('modal.close')}
          className="grid size-9 shrink-0 place-items-center rounded-control text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50"
        >
          <XIcon className="size-5" aria-hidden />
        </button>
      </div>
      <DialogDescription className="px-6 pt-1 text-body-sm text-muted-foreground">{t('topup.step', { n: flow.index + 1, name: t(`topup.steps.${flow.step}`) })}</DialogDescription>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-5 pb-6">
        {flow.step === 'amount' ? (
          <AmountStep flow={flow} />
        ) : flow.step === 'method' ? (
          <MethodStep flow={flow} />
        ) : (
          <ConfirmBox
            callout={<TopupCallout flow={flow} />}
            rows={
              <>
                <SummaryRow label={t('summary.plan')}>{t('summary.planTopup')}</SummaryRow>
                <SummaryRow label={t('summary.method')}>{flow.method ? t(`method.short.${flow.method}`) : '—'}</SummaryRow>
              </>
            }
            total={amount}
            agreed={flow.agreed}
            setAgreed={flow.setAgreed}
            busy={flow.busy}
          />
        )}
      </div>
      <div className="flex items-center gap-3 border-t px-6 py-3.5">
        {flow.back && (
          <Button variant="ghost" onClick={flow.back} disabled={flow.busy}>
            {t('modal.back')}
          </Button>
        )}
        <span className="flex-1" />
        <Button onClick={flow.primary.run} disabled={flow.primary.disabled} loading={flow.primary.label === 'pay' && flow.busy} data-testid="topup-primary">
          {label}
        </Button>
      </div>
      <ConfirmDialog
        open={flow.pendingOther !== null}
        title={t('topup.pendingTitle')}
        confirmLabel={t('confirm.errors.pendingOtherConfirm')}
        cancelLabel={t('confirm.errors.pendingOtherLater')}
        loading={flow.cancelOtherPending}
        onConfirm={flow.cancelOther}
        onClose={flow.dismissPendingOther}
      >
        {t('topup.pendingBody')}{' '}
        {flow.pendingOther && (
          <Link to={`/checkout/redirect?orderId=${encodeURIComponent(flow.pendingOther)}`} className="font-semibold text-primary hover:underline" data-testid="topup-resume">
            {t('topup.resume')}
          </Link>
        )}
      </ConfirmDialog>
    </DialogContent>
  )
}

/** Nạp tiền dialog (TSD donate S1): its state starts over each time it opens. */
export function TopupDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      {open && <TopupBody onClose={onClose} />}
    </Dialog>
  )
}
