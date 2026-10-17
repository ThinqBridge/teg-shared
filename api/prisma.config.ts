import 'dotenv/config'
import { definePrismaConfig } from '@prisma/cli-engine'
import pgvector from '@prisma/orm-extension-pgvector/control'
import { defineConfig as ormConfig } from '@prisma/orm-postgres/config'

export default definePrismaConfig({
  orm: ormConfig({
    contract: './src/prisma/contracts/**/*.prisma',
    db: {
      connection: process.env['DATABASE_URL']!
    },
    extensions: [pgvector],
    migrations: {
      dir: './src/prisma/migrations'
    },
    output: './src/prisma/generated'
  })
})
