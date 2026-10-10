import { useEffect, useRef } from 'react'

export function useModalDialog(enabled: boolean, returnFocusLabel?: string) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (!enabled) return
    const element = dialog.current
    const previousOverflow = document.body.style.overflow
    element?.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      element?.close()
      document.body.style.overflow = previousOverflow
      if (returnFocusLabel) {
        let remainingFrames = 30
        const restoreFocus = () => {
          const target = Array.from(document.querySelectorAll<HTMLButtonElement>('button')).find(
            (button) =>
              !button.disabled &&
              (button.getAttribute('aria-label') === returnFocusLabel ||
                button.textContent?.trim() === returnFocusLabel)
          )
          if (target) target.focus()
          else if (--remainingFrames > 0) requestAnimationFrame(restoreFocus)
        }
        requestAnimationFrame(restoreFocus)
      }
    }
  }, [enabled, returnFocusLabel])
  return dialog
}
