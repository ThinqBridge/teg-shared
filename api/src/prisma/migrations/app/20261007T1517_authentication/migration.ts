#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/70c54f6e9ffbe00a951fb338950470a18b84ccf56dfdc9baee03dbc525348d98/contract'
import endContract from '../../snapshots/70c54f6e9ffbe00a951fb338950470a18b84ccf56dfdc9baee03dbc525348d98/contract.json' with { type: 'json' }
import type { Contract as Start } from '../../snapshots/8a464e1d732a163c52556517849104421259eb431ba83cb8146131f517f5853e/contract'
import startContract from '../../snapshots/8a464e1d732a163c52556517849104421259eb431ba83cb8146131f517f5853e/contract.json' with { type: 'json' }
import { Migration, MigrationCLI, col, fn, lit, primaryKey } from '@prisma/orm-postgres/migration'

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract
  override readonly endContractJson = endContract

  override get operations() {
    return [
      this.dropTable({ schema: 'public', table: 'User' }),
      this.createTable({
        schema: 'public',
        table: 'User',
        columns: [
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('email', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('emailVerified', 'bool', { notNull: true, default: lit(false), codecRef: { codecId: 'pg/bool@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('firstName', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('lastName', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('image', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz', {
            notNull: true,
            default: fn('now()'),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' }
          }),
          col('updatedAt', 'timestamptz', {
            notNull: true,
            default: fn('now()'),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' }
          })
        ],
        constraints: [primaryKey(['id'], { name: 'User_pkey' })]
      }),
      this.createIndex({
        schema: 'public',
        table: 'User',
        index: 'User_email_key',
        columns: ['email'],
        extras: { unique: true }
      }),
      this.createTable({
        schema: 'public',
        table: 'Account',
        columns: [
          col('accessToken', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('accessTokenExpiresAt', 'timestamptz', {
            codecRef: { codecId: 'pg/timestamptz-temporal@1' }
          }),
          col('accountId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz', {
            notNull: true,
            default: fn('now()'),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' }
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('idToken', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('password', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('providerId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('refreshToken', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('refreshTokenExpiresAt', 'timestamptz', {
            codecRef: { codecId: 'pg/timestamptz-temporal@1' }
          }),
          col('scope', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz', {
            notNull: true,
            default: fn('now()'),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' }
          }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } })
        ],
        constraints: [primaryKey(['id'], { name: 'Account_pkey' })]
      }),
      this.createTable({
        schema: 'public',
        table: 'Passkey',
        columns: [
          col('aaguid', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('backedUp', 'bool', { notNull: true, codecRef: { codecId: 'pg/bool@1' } }),
          col('counter', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('createdAt', 'timestamptz', { codecRef: { codecId: 'pg/timestamptz-temporal@1' } }),
          col('credentialID', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('deviceType', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('name', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('publicKey', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('transports', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } })
        ],
        constraints: [primaryKey(['id'], { name: 'Passkey_pkey' })]
      }),
      this.createTable({
        schema: 'public',
        table: 'Session',
        columns: [
          col('createdAt', 'timestamptz', {
            notNull: true,
            default: fn('now()'),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' }
          }),
          col('expiresAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-temporal@1' }
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('ipAddress', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('token', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz', {
            notNull: true,
            default: fn('now()'),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' }
          }),
          col('userAgent', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } })
        ],
        constraints: [primaryKey(['id'], { name: 'Session_pkey' })]
      }),
      this.createTable({
        schema: 'public',
        table: 'Verification',
        columns: [
          col('createdAt', 'timestamptz', {
            notNull: true,
            default: fn('now()'),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' }
          }),
          col('expiresAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-temporal@1' }
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('identifier', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz', {
            notNull: true,
            default: fn('now()'),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' }
          }),
          col('value', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } })
        ],
        constraints: [primaryKey(['id'], { name: 'Verification_pkey' })]
      }),
      this.createIndex({
        schema: 'public',
        table: 'Account',
        index: 'Account_providerId_accountId_key',
        columns: ['providerId', 'accountId'],
        extras: { unique: true }
      }),
      this.createIndex({
        schema: 'public',
        table: 'Account',
        index: 'Account_userId_idx',
        columns: ['userId']
      }),
      this.createIndex({
        schema: 'public',
        table: 'Passkey',
        index: 'Passkey_credentialID_key',
        columns: ['credentialID'],
        extras: { unique: true }
      }),
      this.createIndex({
        schema: 'public',
        table: 'Passkey',
        index: 'Passkey_userId_idx',
        columns: ['userId']
      }),
      this.createIndex({
        schema: 'public',
        table: 'Session',
        index: 'Session_token_key',
        columns: ['token'],
        extras: { unique: true }
      }),
      this.createIndex({
        schema: 'public',
        table: 'Session',
        index: 'Session_userId_idx',
        columns: ['userId']
      }),
      this.createIndex({
        schema: 'public',
        table: 'Verification',
        index: 'Verification_identifier_idx',
        columns: ['identifier']
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Account',
        foreignKey: {
          name: 'Account_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade'
        }
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Passkey',
        foreignKey: {
          name: 'Passkey_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade'
        }
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Session',
        foreignKey: {
          name: 'Session_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade'
        }
      })
    ]
  }
}

MigrationCLI.run(import.meta.url, M)
