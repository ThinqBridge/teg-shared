import { createElement, Fragment, type ReactNode } from 'react'
import { toast } from 'sonner'

export const notificationFeedback = {
  setError(message: string) {
    if (message)
      toast.error(
        createElement(
          Fragment,
          null,
          createElement('strong', null, 'Something went wrong.'),
          ' ',
          createElement('span', { className: 'font-normal' }, message)
        )
      )
  },
  setNotice(message: ReactNode, description?: ReactNode) {
    if (message)
      toast.success(
        description === undefined
          ? message
          : createElement(
              Fragment,
              null,
              message,
              ' ',
              createElement('span', { className: 'font-normal' }, description)
            )
      )
  }
}
