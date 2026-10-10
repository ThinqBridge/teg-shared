import type { Pool } from 'pg'

import { TRPCError } from '@trpc/server'

export async function requireAdministrator(database: Pick<Pool, 'query'>, userId: string) {
  const result = await database.query<{ locked: boolean; role: string }>(
    'SELECT locked, role FROM users WHERE id = $1',
    [userId]
  )
  if (result.rows[0]?.role !== 'SUPERUSER' || result.rows[0].locked) {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'Administrator access is required.' })
  }
}
