import { Trash2 } from 'lucide-react'
import { useEffect, useId, useRef } from 'react'

import { useModalDialog } from '../../utils/useModalDialog'
import { Button } from './Button'

export function ConfirmDialog({
  busy = false,
  message,
  onCancel,
  onConfirm,
  returnFocusLabel,
  title
}: {
  busy?: boolean
  message: string
  onCancel: () => void
  onConfirm: () => void
  returnFocusLabel?: string
  title: string
}) {
  const id = useId()
  const dialog = useModalDialog(true, returnFocusLabel)
  const cancel = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    cancel.current?.focus()
  }, [])
  return (
    <dialog
      aria-describedby={`${id}-message`}
      aria-labelledby={`${id}-title`}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-32px)] w-[calc(100%-32px)] max-w-md overflow-y-auto rounded-lg border border-border-subtle bg-background p-0 text-text-primary shadow-elevated backdrop:bg-black/40"
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onCancel()
      }}
      ref={dialog}
      role="alertdialog"
    >
      <div className="grid justify-items-center gap-4 px-8 pt-8 pb-6 text-center">
        <div className="grid size-20 place-items-center rounded-full bg-danger/10 text-danger">
          <Trash2 aria-hidden size={40} strokeWidth={1.8} />
        </div>
        <h2 className="text-lead font-semibold" id={`${id}-title`}>
          {title}?
        </h2>
        <p className="text-small text-text-secondary wrap-break-word" id={`${id}-message`}>
          {message}
        </p>
      </div>
      <footer className="grid grid-cols-2 gap-3 px-8 pb-8">
        <Button className="bg-danger text-white hover:bg-danger/90" loading={busy} onClick={onConfirm}>
          {title}
        </Button>
        <Button disabled={busy} onClick={onCancel} ref={cancel} variant="secondary">
          Cancel
        </Button>
      </footer>
    </dialog>
  )
}
