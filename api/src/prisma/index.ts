import pgvector from '@prisma/orm-extension-pgvector/runtime'
import postgres from '@prisma/orm-postgres/runtime'

import type { Contract } from './generated/contract.d'

import { env } from '../env'
import contractJson from './generated/contract.json' with { type: 'json' }

export const db = postgres<Contract>({
  contractJson,
  extensions: [pgvector],
  url: env.DATABASE_URL
})
