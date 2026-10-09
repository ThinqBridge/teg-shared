import { Moon, Sun } from 'lucide-react'

import { IconButton } from './IconButton'

export function ThemeToggle({ darkMode, onToggle }: { darkMode: boolean; onToggle: () => void }) {
  return (
    <IconButton
      aria-pressed={darkMode}
      className="text-text-primary hover:text-text-primary"
      icon={darkMode ? Sun : Moon}
      label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
      onClick={onToggle}
    />
  )
}