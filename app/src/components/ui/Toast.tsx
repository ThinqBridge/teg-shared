import { CircleAlert, CircleCheck, Info } from 'lucide-react'
import { Toaster } from 'sonner'

export function Toast() {
  return (
    <Toaster
      closeButton
      duration={5000}
      icons={{
        error: <CircleAlert className="text-danger" size={28} />,
        info: <Info className="text-info" size={28} />,
        success: <CircleCheck className="text-success" size={28} />,
        warning: <CircleAlert className="text-warning" size={28} />
      }}
      position="top-right"
      toastOptions={{
        classNames: {
          closeButton: 'thinqBridge-toast-close',
          content: 'thinqBridge-toast-content',
          description: 'thinqBridge-toast-description',
          icon: 'thinqBridge-toast-icon',
          title: 'thinqBridge-toast-title',
          toast: 'thinqBridge-toast'
        },
        style: {
          background: 'var(--background-elevated)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 14,
          color: 'var(--text-primary)',
          fontFamily: 'inherit',
          width: 'min(520px, calc(100vw - 32px))'
        }
      }}
      visibleToasts={3}
    />
  )
}
