import { useQuery } from '@tanstack/react-query'

import { useTRPC } from './trpc'

function App() {
  const trpc = useTRPC()
  const health = useQuery(trpc.health.queryOptions())

  return (
    <main>
      <h1 className="text-3xl font-bold">Hello, Vite + React!</h1>
      <p role="status">
        {health.isPending
          ? 'Connecting to API...'
          : health.isError
            ? `API error: ${health.error.message}`
            : `API status: ${health.data.status}`}
      </p>
    </main>
  )
}

export default App
