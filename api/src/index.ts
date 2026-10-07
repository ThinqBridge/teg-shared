import express from 'express'

import { env } from './env.js'

const app = express()

const port = env.PORT

app.use(express.json())

app.get('/health', (_req, res) => {
  res.json({
    status: 'ok'
  })
})

app.listen(port, () => {
  console.log(`API running on http://localhost:${port}`)
})
