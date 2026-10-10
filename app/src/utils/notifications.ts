import { toast } from 'sonner'

export const notificationFeedback = {
  setError(message: string) {
    if (message) toast.error(message)
  },
  setNotice(message: string) {
    if (message) toast.success(message)
  }
}
