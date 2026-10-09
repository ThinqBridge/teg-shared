import { useEffect, useState } from 'react'

export function useTheme() {
  const [darkMode, setDarkMode] = useState(() => {
    try {
      const saved = localStorage.getItem('thinqbridge-theme')
      if (saved === 'dark' || saved === 'light') return saved === 'dark'
    } catch {
      return document.documentElement.classList.contains('dark')
    }
    return (
      document.documentElement.classList.contains('dark') || window.matchMedia('(prefers-color-scheme: dark)').matches
    )
  })

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode)
    try {
      localStorage.setItem('thinqbridge-theme', darkMode ? 'dark' : 'light')
    } catch {
      return
    }
  }, [darkMode])

  return { darkMode, toggleTheme: () => setDarkMode((current) => !current) }
}
