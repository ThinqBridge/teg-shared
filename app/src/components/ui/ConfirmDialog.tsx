import { Trash2, X } from 'lucide-react'
import { useId } from 'react'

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
      <div className="grid gap-3 p-6">
        <h2 className="text-lead font-semibold" id={`${id}-title`}>
          {title}
        </h2>
        <p className="text-small text-text-secondary wrap-break-word" id={`${id}-message`}>
          {message}
        </p>
      </div>
      <footer className="flex flex-wrap justify-end gap-3 border-t border-border-subtle bg-background-subtle px-6 py-4">
        <Button autoFocus disabled={busy} icon={X} onClick={onCancel} variant="secondary">
          Cancel deletion
        </Button>
        <Button className="bg-danger text-white hover:bg-danger/90" icon={Trash2} loading={busy} onClick={onConfirm}>
          Confirm {title.toLowerCase()}
        </Button>
      </footer>
    </dialog>
  )
}
