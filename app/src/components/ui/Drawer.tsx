import type { ReactNode } from 'react'

import { X } from 'lucide-react'
import { useId, useState } from 'react'

import { useModalDialog } from '../../utils/useModalDialog'
import { DrawerHeaderContext } from './DrawerHeaderContext'
import { IconButton } from './IconButton'

export function Drawer({
  children,
  disabled = false,
  enabled = true,
  footer,
  onClose,
  returnFocusLabel,
  title
}: {
  children: ReactNode
  disabled?: boolean
  enabled?: boolean
  footer?: ReactNode
  onClose: () => void
  returnFocusLabel?: string
  title: string
}) {
  const dialog = useModalDialog(enabled, returnFocusLabel)
  const titleId = useId()
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null)

  if (!enabled) return children

  return (
    <dialog
      aria-labelledby={titleId}
      className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-full max-w-none border border-border-subtle bg-background p-0 text-text-primary shadow-elevated backdrop:bg-black/40 lg:inset-y-6 lg:right-6 lg:h-auto lg:w-[760px] lg:max-w-[calc(100vw-48px)] lg:rounded-[28px]"
      onCancel={(event) => {
        event.preventDefault()
        if (!disabled) onClose()
      }}
      ref={dialog}
    >
      <DrawerHeaderContext.Provider value={headerSlot}>
        <div className="flex h-full flex-col">
          <header className="flex min-h-18 shrink-0 items-center gap-4 border-b border-border-subtle bg-background-elevated px-7 py-3">
            <h2 className="sr-only" id={titleId}>
              {title}
            </h2>
            <div className="min-w-0 flex-1" ref={setHeaderSlot} />
            <div className="flex min-h-11 items-center border-l border-border-subtle pl-4">
              <IconButton disabled={disabled} icon={X} label="Close drawer" onClick={onClose} />
            </div>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto bg-link/[0.03] px-7 py-6">{children}</div>
          {footer && (
            <footer className="flex shrink-0 flex-wrap justify-end gap-3 border-t border-border-subtle bg-background-elevated px-7 py-5">
              {footer}
            </footer>
          )}
        </div>
      </DrawerHeaderContext.Provider>
    </dialog>
  )
}
