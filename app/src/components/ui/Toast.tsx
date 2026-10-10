import { CircleAlert, CircleCheck, Info } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Toaster } from 'sonner'

export function Toast() {
  const [host, setHost] = useState<HTMLElement>(() => document.body)

  useEffect(() => {
    const updateHost = () => setHost(document.querySelector<HTMLDialogElement>('dialog[open]') ?? document.body)
    const observer = new MutationObserver(updateHost)
    observer.observe(document.body, { attributeFilter: ['open'], attributes: true, childList: true, subtree: true })
    updateHost()
    return () => observer.disconnect()
  }, [])

  return createPortal(
    <Toaster
      closeButton
      duration={5000}
      icons={{
        error: <CircleAlert className="text-danger" size={20} />,
        info: <Info className="text-info" size={20} />,
        success: <CircleCheck className="text-success" size={20} />
      }}
      position="bottom-right"
      toastOptions={{
        style: {
          background: 'var(--background-elevated)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 8,
          color: 'var(--text-primary)',
          fontFamily: 'inherit'
        }
      }}
      visibleToasts={3}
    />,
    host
  )
}
