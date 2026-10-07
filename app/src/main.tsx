import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import './env.ts'
import App from './App.tsx'
import './index.css'
import { TRPCProvider } from './trpc/Providers.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TRPCProvider>
      <App />
    </TRPCProvider>
  </StrictMode>
)
