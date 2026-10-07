import postgres from '@prisma/orm-postgres/runtime'

import type { Contract } from './generated/contract.d'

import { env } from '../env'
import contractJson from './generated/contract.json' with { type: 'json' }

export const db = postgres<Contract>({
  contractJson,
  url: env.DATABASE_URL
})
