import { useTranslation } from 'react-i18next'
import { XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { PendingOtherDialog, PrimaryAction, StepBody, Stepper } from '@/features/billing/components/checkout-flow'
import { useCheckoutFlow } from '@/features/billing/hooks/use-checkout-flow'
import { useSubscribeModal, type SubscribeIntent } from '@/features/billing/stores/subscribe-store'
import { ChannelAvatar } from '@/features/channels/components/channel-avatar'

function ModalBody({ intent, onClose }: { intent: SubscribeIntent; onClose: () => void }) {
  const { t } = useTranslation('billing')
  const flow = useCheckoutFlow({ channel: intent.channel, startStep: intent.step, askedTier: intent.tier ?? null, onLeave: onClose })
  const name = intent.channel.displayName || intent.channel.handle

  return (
    <DialogContent
      showCloseButton={false}
      className="flex max-h-[85vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-180"
      onEscapeKeyDown={(e) => flow.busy && e.preventDefault()}
      onInteractOutside={(e) => flow.busy && e.preventDefault()}
      data-testid="subscribe-modal"
    >
      <div className="flex items-center gap-3 pt-5 pr-4 pl-6">
        <ChannelAvatar channel={intent.channel} className="size-8 shrink-0 outline outline-border" />
        <DialogTitle className="min-w-0 flex-1 truncate font-heading text-[20px] leading-7 font-semibold">{t('modal.title', { channel: name })}</DialogTitle>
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
      <DialogDescription className="sr-only">{t('modal.intro', { channel: name })}</DialogDescription>
      {!flow.own && (
        <div className="px-6 pt-4">
          <Stepper flow={flow} />
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-5 pb-6">
        <StepBody flow={flow} />
      </div>
      {(flow.primary || flow.back) && (
        <div className="flex items-center gap-3 border-t px-6 py-3.5">
          {flow.back && !flow.own ? (
            <Button variant="ghost" onClick={flow.back} disabled={flow.busy}>
              {t('modal.back')}
            </Button>
          ) : null}
          <span className="flex-1" />
          <PrimaryAction flow={flow} />
        </div>
      )}
      <PendingOtherDialog flow={flow} />
    </DialogContent>
  )
}

/** Modal/Dialog 720 (frame 28): Esc / × close every step except while the order is being created. */
export function SubscribeModal() {
  const intent = useSubscribeModal((s) => s.intent)
  const nonce = useSubscribeModal((s) => s.nonce)
  const close = useSubscribeModal((s) => s.close)

  return (
    <Dialog open={intent !== null} onOpenChange={(open) => !open && close()}>
      {intent && <ModalBody key={nonce} intent={intent} onClose={close} />}
    </Dialog>
  )
}
