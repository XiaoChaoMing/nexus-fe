import { useEffect, useId, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { GiftIcon, MinusIcon, PlusIcon, XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { useGatedAction } from '@/features/auth/hooks/use-gated-action'
import { useAuthStore } from '@/features/auth/stores/auth-store'
import { billingApi } from '@/features/billing/api/billing-api'
import { Callout } from '@/features/billing/components/checkout-flow'
import { GiftItemIcon } from '@/features/billing/components/gift-icon'
import { SummaryRow, Vnd } from '@/features/billing/components/parts'
import { billingKeys, useGiftItems, useUserId, useWallet } from '@/features/billing/hooks/use-billing'
import { giftError, type GiftError } from '@/features/billing/lib/errors'
import { createKeyRing } from '@/features/billing/lib/idempotency'
import { useGiftRequest } from '@/features/billing/stores/gift-store'
import { GIFT_MAX_QUANTITY, GIFT_MESSAGE_MAX, giftMessageLength, giftQuantity } from '@/features/billing/lib/wallet'
import type { ChannelRef, Money } from '@/features/billing/types'
import { formatVnd } from '@/lib/format'
import { cn } from '@/lib/utils'

function ErrorCallout({ error, onTopup }: { error: GiftError; onTopup: () => void }) {
  const { t } = useTranslation('billing')
  if (error.kind === 'field') return null
  if (error.kind === 'insufficient') {
    return (
      <Callout
        tone="warning"
        action={
          <Button asChild size="sm" variant="secondary">
            <Link to="/wallet?topup=1" onClick={onTopup} data-testid="gift-topup">
              {t('gift.topup')}
            </Link>
          </Button>
        }
      >
        <span data-testid="gift-insufficient">{t('gift.errors.insufficient')}</span>
      </Callout>
    )
  }

  return <Callout tone="warning">{t(`gift.errors.${error.kind}`)}</Callout>
}

function GiftBody({ channel, onClose }: { channel: ChannelRef; onClose: () => void }) {
  const { t } = useTranslation('billing')
  const qc = useQueryClient()
  const userId = useUserId()
  const ids = useId()
  const items = useGiftItems()
  const wallet = useWallet()
  const [itemId, setItemId] = useState<string | null>(null)
  const [quantity, setQuantity] = useState(1)
  const [message, setMessage] = useState('')
  const [error, setError] = useState<GiftError | null>(null)
  const keys = useRef(createKeyRing())
  const list = items.data ?? []
  const item = list.find((i) => i.id === itemId) ?? list[0] ?? null
  const total = item ? item.price.amount * quantity : 0
  const balance = wallet.data?.amount ?? null
  const short = balance !== null && total > balance
  const messageLength = giftMessageLength(message)
  const name = channel.displayName || channel.handle
  const setBalance = (m: Money) => userId && qc.setQueryData(billingKeys.wallet(userId), m)

  const send = useMutation({
    mutationFn: () => {
      if (!item) throw new Error('no item')
      const body = { itemId: item.id, quantity, message: message.trim() || undefined }

      return billingApi.sendGift(channel.id, body, keys.current.keyFor({ channelId: channel.id, ...body }))
    },
    onMutate: () => setError(null),
    onSuccess: ({ gift, balance: next }) => {
      keys.current.reset()
      setBalance(next)
      if (userId) void qc.invalidateQueries({ queryKey: billingKeys.walletEntries(userId) })
      toast.success(t('gift.sent', { quantity: gift.quantity, item: gift.item.name, channel: name }))
      onClose()
    },
    onError: (err) => {
      const e = giftError(err)
      if (e.kind === 'inactive') {
        setItemId(null)
        void items.refetch()
      }
      if (e.kind === 'insufficient' && e.balance !== null) setBalance({ amount: e.balance, currency: 'VND' })
      setError(e)
    },
  })

  const fieldError = (field: 'quantity' | 'message' | 'itemId') => (error?.kind === 'field' && error.field === field ? t(`gift.errors.fields.${field}`) : null)
  const shownError: GiftError | null = error ?? (short ? { kind: 'insufficient', balance } : null)
  const step = (d: number) => {
    setError(null)
    setQuantity((q) => giftQuantity(q + d))
  }

  return (
    <DialogContent
      showCloseButton={false}
      className="flex max-h-[85vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-140"
      onEscapeKeyDown={(e) => send.isPending && e.preventDefault()}
      onInteractOutside={(e) => send.isPending && e.preventDefault()}
      data-testid="gift-dialog"
    >
      <div className="flex items-center gap-3 pt-5 pr-4 pl-6">
        <DialogTitle className="min-w-0 flex-1 truncate font-heading text-[20px] leading-7 font-semibold">{t('gift.title', { channel: name })}</DialogTitle>
        <button
          type="button"
          onClick={onClose}
          disabled={send.isPending}
          aria-label={t('modal.close')}
          className="grid size-9 shrink-0 place-items-center rounded-control text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50"
        >
          <XIcon className="size-5" aria-hidden />
        </button>
      </div>
      <DialogDescription className="sr-only">{t('gift.intro', { channel: name })}</DialogDescription>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 pt-4 pb-5">
        {items.isPending ? (
          <div className="grid grid-cols-3 gap-2" aria-busy>
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Skeleton key={i} className="h-22 rounded-lg" />
            ))}
          </div>
        ) : items.isError ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center" role="alert">
            <p className="text-body-md text-muted-foreground">{t('gift.loadFailed')}</p>
            <Button variant="secondary" onClick={() => void items.refetch()}>
              {t('redirect.retry')}
            </Button>
          </div>
        ) : list.length === 0 ? (
          <p className="py-6 text-center text-body-md text-muted-foreground">{t('gift.empty')}</p>
        ) : (
          <div role="radiogroup" aria-label={t('gift.items')} className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {list.map((i) => (
              <button
                key={i.id}
                type="button"
                role="radio"
                aria-checked={item?.id === i.id}
                onClick={() => {
                  setError(null)
                  setItemId(i.id)
                }}
                className={cn(
                  'flex flex-col items-center gap-1 rounded-lg bg-surface px-2 py-3 text-center outline-1 outline-border hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring',
                  item?.id === i.id && 'bg-primary/6 outline-2 outline-primary',
                )}
                data-testid="gift-item"
                data-name={i.name}
              >
                <GiftItemIcon icon={i.icon} className="size-7 text-primary" />
                <span className="w-full truncate text-body-sm font-semibold text-foreground">{i.name}</span>
                <Vnd value={i.price.amount} className="text-label-sm text-muted-foreground" />
              </button>
            ))}
          </div>
        )}
        {fieldError('itemId') && <p className="text-label-sm text-destructive-text" role="alert">{fieldError('itemId')}</p>}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${ids}-q`}>{t('gift.quantity')}</Label>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="icon" onClick={() => step(-1)} disabled={quantity <= 1} aria-label={t('gift.less')}>
              <MinusIcon />
            </Button>
            <Input
              id={`${ids}-q`}
              type="number"
              inputMode="numeric"
              min={1}
              max={GIFT_MAX_QUANTITY}
              value={quantity}
              onChange={(e) => {
                setError(null)
                setQuantity(giftQuantity(e.target.value))
              }}
              aria-invalid={fieldError('quantity') ? true : undefined}
              className="w-20 text-center tabular-nums"
              data-testid="gift-quantity"
            />
            <Button variant="secondary" size="icon" onClick={() => step(1)} disabled={quantity >= GIFT_MAX_QUANTITY} aria-label={t('gift.more')}>
              <PlusIcon />
            </Button>
          </div>
          {fieldError('quantity') && <p className="text-label-sm text-destructive-text" role="alert">{fieldError('quantity')}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${ids}-m`}>{t('gift.message')}</Label>
          <Textarea
            id={`${ids}-m`}
            value={message}
            maxLength={GIFT_MESSAGE_MAX}
            placeholder={t('gift.messagePlaceholder')}
            onChange={(e) => {
              setError(null)
              setMessage(e.target.value)
            }}
            aria-invalid={fieldError('message') ? true : undefined}
            className="max-h-28 resize-none"
            data-testid="gift-message"
          />
          <span className="flex justify-between gap-3 text-label-sm font-normal text-muted-foreground">
            <span className={cn(fieldError('message') && 'text-destructive-text')} role={fieldError('message') ? 'alert' : undefined}>
              {fieldError('message') ?? t('gift.messageHint')}
            </span>
            <span className="tabular-nums">
              {messageLength}/{GIFT_MESSAGE_MAX}
            </span>
          </span>
        </div>
        <div className="flex flex-col gap-2.5 rounded-panel bg-surface p-4 outline-1 outline-border">
          <SummaryRow label={t('gift.balance')}>
            {balance === null ? '—' : <Vnd value={balance} className={cn(balance < 0 && 'text-destructive-text')} />}
          </SummaryRow>
          <span className="h-px bg-border" aria-hidden />
          <div className="flex items-center justify-between gap-3">
            <span className="text-body-md font-semibold text-foreground">{t('confirm.total')}</span>
            <span data-testid="gift-total">
              <Vnd value={total} className="text-[20px] font-semibold text-foreground" />
            </span>
          </div>
        </div>
        {shownError && <ErrorCallout error={shownError} onTopup={onClose} />}
      </div>
      <div className="flex items-center gap-3 border-t px-6 py-3.5">
        <span className="flex-1 text-label-sm font-normal text-muted-foreground">{t('gift.feeNote')}</span>
        <Button onClick={() => send.mutate()} disabled={!item || short || send.isPending} loading={send.isPending} data-testid="gift-send">
          <GiftIcon />
          {t('gift.send', { amount: formatVnd(total) })}
        </Button>
      </div>
    </DialogContent>
  )
}

type ButtonProps = {
  channel: ChannelRef
  /** The page knows the viewer owns the channel. */
  owner?: boolean
  /** `icon`: the 32/44 px button of the chat input; `button`: the channel header. */
  variant?: 'button' | 'icon'
  className?: string
}

/**
 * "Tặng quà" (TSD donate S3): hidden on the viewer's own channel; a guest signs in first and the dialog opens again.
 */
export function GiftButton({ channel, owner, variant = 'button', className }: ButtonProps) {
  const { t } = useTranslation('billing')
  const signedIn = useAuthStore((s) => s.status === 'authenticated')
  const own = useAuthStore((s) => s.me?.channelId === channel.id) || owner === true
  const gated = useGatedAction()
  const [open, setOpen] = useState(false)
  // A guest who signed in from this button (`pendingAction = gift`) gets the dialog back, now or once mounted.
  useEffect(() => {
    if (!signedIn || own) return
    const claim = () => {
      if (useGiftRequest.getState().take(channel.id)) setOpen(true)
    }
    claim()

    return useGiftRequest.subscribe(claim)
  }, [signedIn, own, channel.id])
  if (own) return null
  const click = () => (signedIn ? setOpen(true) : gated({ type: 'gift', params: { channelId: channel.id } }))

  return (
    <>
      {variant === 'icon' ? (
        <button
          type="button"
          onClick={click}
          aria-label={t('gift.button')}
          title={t('gift.button')}
          className={cn('grid shrink-0 place-items-center rounded-control text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring', className)}
          data-testid="chat-gift-button"
        >
          <GiftIcon className="size-5" aria-hidden />
        </button>
      ) : (
        <Button variant="secondary" onClick={click} className={cn('h-10 border', className)} data-testid="gift-button">
          <GiftIcon className="text-primary" />
          {t('gift.button')}
        </Button>
      )}
      <Dialog open={open} onOpenChange={(o) => !o && setOpen(false)}>
        {open && <GiftBody channel={channel} onClose={() => setOpen(false)} />}
      </Dialog>
    </>
  )
}
