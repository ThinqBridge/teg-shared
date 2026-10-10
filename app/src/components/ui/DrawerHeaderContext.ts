import { createContext, useContext } from 'react'

export const DrawerHeaderContext = createContext<HTMLElement | null>(null)

export function useDrawerHeaderSlot() {
  return useContext(DrawerHeaderContext)
}
