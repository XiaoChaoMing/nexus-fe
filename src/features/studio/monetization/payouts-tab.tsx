import { useId, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Trans, useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { CircleAlertIcon, ClockIcon, InfoIcon, ReceiptTextIcon, RotateCcwIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { TextField } from '@/components/ui/text-field'
import { billingApi } from '@/features/billing/api/billing-api'
import { NoteInline, PayoutStatusBadge, Vnd } from '@/features/billing/components/parts'
import { payoutError } from '@/features/billing/lib/errors'
import { createKeyRing } from '@/features/billing/lib/idempotency'
import { parseAmountInput } from '@/features/billing/lib/money'
import { BANKS, isOpenPayout, normalizeAccountName, PAYOUT_MAX, payoutFormState, retryablePayout, validatePayout, type PayoutFieldErrors } from '@/features/billing/lib/payout'
import type { Payout, Summary } from '@/features/billing/types'
import { EmptyPanel, InlineError } from '@/features/discover/components/list-states'
import { useMonetizationSummary, usePayoutHistory, useStudioKey } from '@/features/studio/monetization/use-monetization'
import { currentLocale } from '@/i18n'
import { formatDay, formatVnd } from '@/lib/format'
import { cn } from '@/lib/utils'

const SELECT_CLASS =
  'h-10 w-full rounded-lg border border-input bg-surface px-3 text-body-md text-foreground outline-none focus-visible:border-primary aria-invalid:border-destructive disabled:opacity-50'

function useFieldText() {
  const { t } = useTranslation('studio')

  return (errors: PayoutFieldErrors, field: keyof PayoutFieldErrors, s: Summary): string | undefined => {
    const e = errors[field]
    if (!e) return undefined
    switch (field) {
      case 'amount':
        return e === 'over'
          ? t('monetization.payouts.errors.over', { available: formatVnd(s.available.amount) })
          : e === 'max'
            ? t('monetization.payouts.errors.max', { max: formatVnd(PAYOUT_MAX) })
            : t('monetization.payouts.errors.min', { min: formatVnd(s.payoutMin.amount) })
      case 'bankCode':
        return t('monetization.payouts.errors.bank')
      case 'accountNumber':
        return t('monetization.payouts.errors.account')
      case 'accountName':
        return e === 'format' ? t('monetization.payouts.errors.nameFormat') : t('monetization.payouts.errors.nameLength')
    }
  }
}

function PayoutForm({ summary, disabled }: { summary: Summary; disabled: boolean }) {
  const { t } = useTranslation(['studio', 'common'])
  const qc = useQueryClient()
  const key = useStudioKey()
  const amountId = useId()
  const bankId = useId()
  const fieldText = useFieldText()
  const [amountText, setAmountText] = useState('')
  const [amount, setAmount] = useState<number | null>(null)
  const [bankCode, setBankCode] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [accountName, setAccountName] = useState('')
  const [touched, setTouched] = useState<Partial<Record<keyof PayoutFieldErrors, boolean>>>({})
  const [serverErrors, setServerErrors] = useState<PayoutFieldErrors>({})
  const [confirming, setConfirming] = useState(false)
  const keys = useRef(createKeyRing())
  const input = { amount, bankCode, accountNumber, accountName: accountName.trim() }
  const errors = { ...validatePayout(input, { min: summary.payoutMin.amount, available: summary.available.amount }), ...serverErrors }
  const shown = (f: keyof PayoutFieldErrors) => (touched[f] ? fieldText(errors, f, summary) : undefined)
  const bankName = BANKS.find((b) => b.code === bankCode)?.code ?? bankCode

  const send = useMutation({
    mutationFn: () => billingApi.requestPayout({ amount: amount ?? 0, bankCode, accountNumber, accountName: accountName.trim() }, keys.current.keyFor({ ...input })),
    onSuccess: () => {
      keys.current.reset()
      setConfirming(false)
      toast.success(t('monetization.payouts.sent'))
      setAmount(null)
      setAmountText('')
      setAccountNumber('')
      setAccountName('')
      setBankCode('')
      setTouched({})
      void qc.invalidateQueries({ queryKey: key })
    },
    onError: (err) => {
      setConfirming(false)
      const e = payoutError(err)
      if (e.kind === 'field') {
        const code = e.code.toLowerCase()
        setServerErrors({ [e.field]: e.field === 'amount' ? (code === 'max' ? 'max' : 'min') : e.field === 'accountName' && code === 'format' ? 'format' : e.field === 'accountName' ? 'length' : e.field === 'bankCode' ? 'required' : 'format' })
        setTouched((x) => ({ ...x, [e.field]: true }))
      } else if (e.kind === 'insufficient' || e.kind === 'pending') {
        void qc.invalidateQueries({ queryKey: key })
        toast.error(t('monetization.payouts.failed'))
      } else {
        toast.error(t('monetization.payouts.failed'))
      }
    },
  })

  const submit = () => {
    setTouched({ amount: true, bankCode: true, accountNumber: true, accountName: true })
    if (Object.values(errors).every((e) => !e)) setConfirming(true)
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      noValidate
      data-testid="payout-form"
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={amountId}>{t('monetization.payouts.amount')}</Label>
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Input
              id={amountId}
              inputMode="numeric"
              autoComplete="off"
              value={amountText}
              disabled={disabled}
              aria-invalid={shown('amount') ? true : undefined}
              onChange={(e) => {
                const next = parseAmountInput(e.target.value, currentLocale())
                setAmountText(next.text)
                setAmount(next.value)
                setServerErrors((x) => ({ ...x, amount: undefined }))
              }}
              onBlur={() => setTouched((x) => ({ ...x, amount: true }))}
              className="pr-8 tabular-nums"
              data-testid="payout-amount"
            />
            <span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-body-md text-muted-foreground" aria-hidden>
              ₫
            </span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={() => {
              const next = parseAmountInput(String(Math.max(0, summary.available.amount)), currentLocale())
              setAmountText(next.text)
              setAmount(next.value)
              setTouched((x) => ({ ...x, amount: true }))
            }}
          >
            {t('monetization.payouts.all')}
          </Button>
        </div>
        {shown('amount') ? (
          <p role="alert" className="flex items-center gap-1 text-label-sm text-destructive-text">
            <CircleAlertIcon className="size-3.5" aria-hidden />
            {shown('amount')}
          </p>
        ) : (
          <p className="text-label-sm text-subtle-foreground tabular-nums">
            {t('monetization.payouts.amountHint', { min: formatVnd(summary.payoutMin.amount), max: formatVnd(Math.max(0, summary.available.amount)) })}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={bankId}>{t('monetization.payouts.bank')}</Label>
        <select
          id={bankId}
          className={SELECT_CLASS}
          value={bankCode}
          disabled={disabled}
          aria-invalid={shown('bankCode') ? true : undefined}
          onChange={(e) => setBankCode(e.target.value)}
          onBlur={() => setTouched((x) => ({ ...x, bankCode: true }))}
          data-testid="payout-bank"
        >
          <option value="">{t('monetization.payouts.bankPlaceholder')}</option>
          {BANKS.map((b) => (
            <option key={b.code} value={b.code}>
              {b.code} · {b.name}
            </option>
          ))}
        </select>
        {shown('bankCode') && (
          <p role="alert" className="flex items-center gap-1 text-label-sm text-destructive-text">
            <CircleAlertIcon className="size-3.5" aria-hidden />
            {shown('bankCode')}
          </p>
        )}
      </div>
      <TextField
        label={t('monetization.payouts.account')}
        hint={t('monetization.payouts.accountHint')}
        error={shown('accountNumber')}
        inputMode="numeric"
        autoComplete="off"
        value={accountNumber}
        disabled={disabled}
        maxLength={20}
        onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ''))}
        onBlur={() => setTouched((x) => ({ ...x, accountNumber: true }))}
        data-testid="payout-account"
      />
      <TextField
        label={t('monetization.payouts.name')}
        hint={t('monetization.payouts.nameHint')}
        error={shown('accountName')}
        autoComplete="off"
        value={accountName}
        disabled={disabled}
        maxLength={100}
        onChange={(e) => setAccountName(normalizeAccountName(e.target.value))}
        onBlur={() => {
          setAccountName((n) => n.trim())
          setTouched((x) => ({ ...x, accountName: true }))
        }}
        data-testid="payout-name"
      />
      <div className="flex flex-col gap-2">
        <NoteInline>{t('monetization.payouts.encrypted')}</NoteInline>
        <NoteInline>{t('monetization.payouts.manual')}</NoteInline>
      </div>
      <Button type="submit" disabled={disabled} className="max-md:h-11 md:self-start" data-testid="payout-submit">
        {t('monetization.payouts.submit')}
      </Button>
      <ConfirmDialog
        open={confirming}
        title={t('monetization.payouts.confirmTitle', { amount: formatVnd(amount ?? 0), bank: bankName, last4: accountNumber.slice(-4), name: accountName.trim() }).replace(/<\/?b>/g, '')}
        confirmLabel={t('monetization.payouts.confirm')}
        cancelLabel={t('monetization.payouts.check')}
        loading={send.isPending}
        onConfirm={() => send.mutate()}
        onClose={() => setConfirming(false)}
      >
        {t('monetization.payouts.confirmBody')}
      </ConfirmDialog>
    </form>
  )
}

function Account({ p }: { p: Payout }) {
  return (
    <span className="whitespace-nowrap">
      {p.bank.code} ••••{p.bank.last4}
      {p.bank.accountName ? ` · ${p.bank.accountName}` : ''}
    </span>
  )
}

/** The note of a closed payout: the transfer reference once PAID, the reason once FAILED / REJECTED. */
function usePayoutNote() {
  const { t } = useTranslation('studio')

  return (p: Payout): string | null => {
    if (p.status === 'PAID') return p.providerRef ? t('monetization.payouts.reference', { ref: p.providerRef }) : null
    if (p.status === 'FAILED') return p.failureReason
    if (p.status === 'REJECTED') return p.rejectReason

    return null
  }
}

function History() {
  const { t } = useTranslation('studio')
  const note = usePayoutNote()
  const q = usePayoutHistory()
  const items = q.data?.pages.flatMap((p) => p.items) ?? []

  return (
    <section className="flex min-w-0 flex-col gap-3" aria-labelledby="payout-history">
      <h2 id="payout-history" className="font-heading text-headline-sm">
        {t('monetization.payouts.historyTitle')}
      </h2>
      {q.isPending ? (
        <Skeleton className="h-40 rounded-panel" />
      ) : q.isError && items.length === 0 ? (
        <InlineError label={t('monetization.payouts.loadFailed')} onRetry={() => void q.refetch()} />
      ) : items.length === 0 ? (
        <EmptyPanel icon={ReceiptTextIcon} title={t('monetization.payouts.empty')} testId="payouts-empty" />
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-panel border bg-surface md:block">
            <table className="w-full text-left text-body-sm">
              <thead className="text-label-sm text-muted-foreground">
                <tr className="border-b">
                  <th scope="col" className="px-3 py-2.5 font-medium whitespace-nowrap">{t('monetization.payouts.cols.date')}</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium whitespace-nowrap">{t('monetization.payouts.cols.amount')}</th>
                  <th scope="col" className="px-3 py-2.5 font-medium whitespace-nowrap">{t('monetization.payouts.cols.account')}</th>
                  <th scope="col" className="px-3 py-2.5 font-medium whitespace-nowrap">{t('monetization.payouts.cols.status')}</th>
                  <th scope="col" className="px-3 py-2.5 font-medium whitespace-nowrap">{t('monetization.payouts.cols.reviewed')}</th>
                  <th scope="col" className="px-3 py-2.5 font-medium whitespace-nowrap">{t('monetization.payouts.cols.note')}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((p) => (
                  <tr key={p.id} className="h-13 border-b last:border-0" data-testid="payout-row" data-status={p.status}>
                    <td className="px-3 whitespace-nowrap text-muted-foreground tabular-nums">{formatDay(p.createdAt)}</td>
                    <td className="px-3 text-right font-semibold text-foreground">
                      <Vnd value={p.amount.amount} />
                    </td>
                    <td className="px-3 text-foreground">
                      <Account p={p} />
                    </td>
                    <td className="px-3">
                      <PayoutStatusBadge status={p.status} label={t(`monetization.payouts.status.${p.status}`)} />
                    </td>
                    <td className="px-3 whitespace-nowrap text-muted-foreground tabular-nums">{p.settledAt || p.reviewedAt ? formatDay(p.settledAt ?? p.reviewedAt ?? '') : '—'}</td>
                    <td className="max-w-60 px-3 text-muted-foreground" data-testid="payout-note">{note(p) ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="flex flex-col gap-2 md:hidden">
            {items.map((p) => (
              <li key={p.id} className="flex flex-col gap-1.5 rounded-lg border bg-surface p-3 text-body-sm" data-testid="payout-card" data-status={p.status}>
                <span className="flex items-center justify-between gap-3">
                  <Vnd value={p.amount.amount} className="text-body-md font-semibold text-foreground" />
                  <PayoutStatusBadge status={p.status} label={t(`monetization.payouts.status.${p.status}`)} />
                </span>
                <span className="text-muted-foreground">
                  <Account p={p} /> · {formatDay(p.createdAt)}
                </span>
                {note(p) && (
                  <span className="text-muted-foreground" data-testid="payout-note">
                    {note(p)}
                  </span>
                )}
              </li>
            ))}
          </ul>
          {q.hasNextPage ? (
            <Button variant="ghost" className="self-center" onClick={() => void q.fetchNextPage()} loading={q.isFetchingNextPage}>
              {t('monetization.loadMore')}
            </Button>
          ) : (
            <span className="self-center text-body-sm text-subtle-foreground">{t('monetization.allShown')}</span>
          )}
        </>
      )}
    </section>
  )
}

/** Tab Rút tiền (33): the request form (or why it is closed) and the request history. */
export function PayoutsTab({ suspended }: { suspended: boolean }) {
  const { t } = useTranslation('studio')
  const summary = useMonetizationSummary('7d')
  const history = usePayoutHistory()
  const note = usePayoutNote()
  const [retryingId, setRetryingId] = useState<string | null>(null)
  const s = summary.data
  const items = history.data?.pages.flatMap((p) => p.items) ?? []
  const pendingPayout = items.find((p) => isOpenPayout(p.status)) ?? null
  const state = s ? payoutFormState({ summary: s, hasPending: pendingPayout !== null || s.pendingPayout.amount > 0, suspended }) : null
  // The form stays behind "Rút lại" after a failed / rejected payout until the creator asks for it.
  const retry = state && state !== 'pending' && state !== 'suspended' ? retryablePayout(items) : null
  const retryNote = retry ? note(retry) : null

  return (
    <div className="grid gap-6 2xl:grid-cols-[480px_minmax(0,1fr)]" data-testid="monetization-payouts">
      <section className="flex w-full max-w-120 flex-col gap-4 rounded-xl border bg-surface p-5 2xl:max-w-none" aria-labelledby="payout-form-title">
        <h2 id="payout-form-title" className="font-heading text-headline-sm">
          {t('monetization.payouts.formTitle')}
        </h2>
        {summary.isError && !s ? (
          <InlineError label={t('monetization.overview.failed')} onRetry={() => void summary.refetch()} />
        ) : !s || !state ? (
          <Skeleton className="h-80" />
        ) : state === 'pending' ? (
          <div className="flex flex-col gap-2 rounded-lg bg-warning/15 p-4" role="status" data-testid="payout-pending">
            <span className="flex items-center gap-2 text-body-md font-semibold text-foreground">
              <ClockIcon className="size-4.5 text-warning" aria-hidden />
              {t(pendingPayout && pendingPayout.status !== 'REQUESTED' ? 'monetization.payouts.processingTitle' : 'monetization.payouts.pendingTitle')}
            </span>
            {pendingPayout && (
              <span className="text-body-md text-foreground tabular-nums">
                {t('monetization.payouts.pendingLine', { amount: formatVnd(pendingPayout.amount.amount), bank: pendingPayout.bank.code, last4: pendingPayout.bank.last4, date: formatDay(pendingPayout.createdAt) })}
              </span>
            )}
            <span className="text-body-sm text-muted-foreground">{t('monetization.payouts.pendingNote')}</span>
          </div>
        ) : retry && retryingId !== retry.id ? (
          <div className="flex flex-col gap-2 rounded-lg bg-destructive/10 p-4" role="status" data-testid="payout-retry">
            <span className="flex items-center gap-2 text-body-md font-semibold text-foreground">
              <CircleAlertIcon className="size-4.5 text-destructive-text" aria-hidden />
              {t(retry.status === 'FAILED' ? 'monetization.payouts.failedTitle' : 'monetization.payouts.rejectedTitle')}
            </span>
            <span className="text-body-md text-foreground tabular-nums">
              {t('monetization.payouts.pendingLine', { amount: formatVnd(retry.amount.amount), bank: retry.bank.code, last4: retry.bank.last4, date: formatDay(retry.createdAt) })}
            </span>
            {retryNote && <span className="text-body-md text-foreground">{t('monetization.payouts.reason', { reason: retryNote })}</span>}
            <span className="text-body-sm text-muted-foreground">{t('monetization.payouts.refunded')}</span>
            <Button variant="secondary" className="mt-1 self-start" onClick={() => setRetryingId(retry.id)} data-testid="payout-retry-button">
              <RotateCcwIcon />
              {t('monetization.payouts.retry')}
            </Button>
          </div>
        ) : (
          <>
            <p className="flex items-baseline gap-2 text-body-md text-muted-foreground">
              {t('monetization.payouts.available')}
              <Vnd value={s.available.amount} className={cn('font-heading text-headline-sm font-bold', s.available.amount < 0 ? 'text-destructive-text' : 'text-foreground')} />
            </p>
            {state === 'insufficient' && (
              <p className="flex items-start gap-2 rounded-lg bg-cyan/15 px-3 py-2.5 text-body-md text-foreground" role="status" data-testid="payout-insufficient">
                <InfoIcon className="mt-0.5 size-4.5 shrink-0 text-cyan" aria-hidden />
                <span className="tabular-nums">
                  <Trans t={t} i18nKey="monetization.payouts.insufficient" values={{ min: formatVnd(s.payoutMin.amount), available: formatVnd(s.available.amount) }} />
                </span>
              </p>
            )}
            {state === 'negative' && (
              <p className="flex items-start gap-2 rounded-lg bg-warning/15 px-3 py-2.5 text-body-md text-foreground" role="status">
                <InfoIcon className="mt-0.5 size-4.5 shrink-0 text-warning" aria-hidden />
                {t('monetization.overview.negative')}
              </p>
            )}
            <PayoutForm summary={s} disabled={state !== 'open'} />
          </>
        )}
      </section>
      <History />
    </div>
  )
}
