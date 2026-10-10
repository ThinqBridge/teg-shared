interface AsyncActionState {
  setBusy: (busy: boolean) => void
  setError: (error: string) => void
  setNotice?: (notice: string) => void
}

export function authErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.'
}

export async function runAsyncAction(action: () => Promise<void>, state: AsyncActionState) {
  state.setBusy(true)
  state.setError('')
  state.setNotice?.('')
  try {
    await action()
  } catch (caught) {
    state.setError(authErrorMessage(caught))
  } finally {
    state.setBusy(false)
  }
}
