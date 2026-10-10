import type { ReactNode } from 'react'

import { X } from 'lucide-react'
import { useId } from 'react'

import { useModalDialog } from '../../utils/useModalDialog'
import { IconButton } from './IconButton'

export function Drawer({
  children,
  disabled = false,
  enabled = true,
  footer,
  onClose,
  returnFocusLabel,
  title,
  width = 640
}: {
  children: ReactNode
  disabled?: boolean
  enabled?: boolean
  footer?: ReactNode
  onClose: () => void
  returnFocusLabel?: string
  title: string
  width?: number
}) {
  const dialog = useModalDialog(enabled, returnFocusLabel)
  const titleId = useId()

  if (!enabled) return children

  return (
    <dialog
      aria-labelledby={titleId}
      className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-full border-l border-border-subtle bg-background p-0 text-text-primary shadow-elevated backdrop:bg-black/40"
      onCancel={(event) => {
        event.preventDefault()
        if (!disabled) onClose()
      }}
      ref={dialog}
      style={{ maxWidth: width }}
    >
      <div className="flex h-full flex-col">
        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-border-subtle px-6 py-5">
          <h2 className="text-lead font-semibold" id={titleId}>
            {title}
          </h2>
          <IconButton disabled={disabled} icon={X} label="Close drawer" onClick={onClose} />
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-6">{children}</div>
        {footer && (
          <footer className="flex shrink-0 flex-wrap justify-end gap-3 border-t border-border-subtle bg-background px-6 py-4">
            {footer}
          </footer>
        )}
      </div>
    </dialog>
  )
}
