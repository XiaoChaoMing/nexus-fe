import { useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { TextField } from '@/components/ui/text-field'
import { CHAT_LIMITS } from '@/features/chat/lib/constants'
import { guestNameError, type GuestNameError } from '@/features/chat/lib/guest-name'

type Props = {
  /** The server's refusal of the saved name (taken, blocked word…), shown until the name is edited. */
  error: GuestNameError | null
  initial: string | null
  onSave: (name: string) => void
  onClose: () => void
  /** The chat input: focus goes back there when the dialog closes. */
  returnFocus: RefObject<HTMLTextAreaElement | null>
}

/** Guest chat: the nickname a guest chats under, checked here with the server's rules before it is sent. */
export function GuestNameDialog({ error, initial, onSave, onClose, returnFocus }: Props) {
  const { t } = useTranslation('chat')
  const { t: tc } = useTranslation('common')
  const [name, setName] = useState(initial ?? '')
  const [shown, setShown] = useState<GuestNameError | null>(error)

  const submit = () => {
    const local = guestNameError(name)
    if (local) {
      setShown(local)

      return
    }
    onSave(name)
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="gap-4 bg-surface sm:max-w-100"
        onCloseAutoFocus={(e) => {
          e.preventDefault()
          returnFocus.current?.focus()
        }}
        data-testid="guest-name-dialog"
      >
        <DialogHeader className="text-left">
          <DialogTitle className="text-lg leading-6.25">{t('guestName.title')}</DialogTitle>
          <DialogDescription className="text-body-sm">{t('guestName.hint')}</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <TextField
            label={t('guestName.label')}
            value={name}
            autoFocus
            autoComplete="nickname"
            // Room for spaces the server collapses; the length rule is checked on the cleaned name.
            maxLength={CHAT_LIMITS.guestNameMax * 2}
            onChange={(e) => {
              setName(e.target.value)
              setShown(null)
            }}
            error={shown ? t(`guestName.error.${shown}`) : undefined}
            data-testid="guest-name-input"
          />
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              {tc('actions.cancel')}
            </Button>
            <Button type="submit" data-testid="guest-name-save">
              {t('guestName.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
