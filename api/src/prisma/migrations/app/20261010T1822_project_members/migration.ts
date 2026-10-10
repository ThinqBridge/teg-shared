#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/07b5a849319340b695348b4f32da435507a53847c7559727dc8f5bae15ddc19b/contract'
import startContract from '../../snapshots/07b5a849319340b695348b4f32da435507a53847c7559727dc8f5bae15ddc19b/contract.json' with { type: 'json' }
import type { Contract as End } from '../../snapshots/e90f538eb77fb1c3b01681adc04f6f9e5e47ad290fc68e74f8bce60314727dc6/contract'
import endContract from '../../snapshots/e90f538eb77fb1c3b01681adc04f6f9e5e47ad290fc68e74f8bce60314727dc6/contract.json' with { type: 'json' }
import { Migration, MigrationCLI, col, fn, lit, primaryKey, rawSql } from '@prisma/orm-postgres/migration'

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract
  override readonly endContractJson = endContract

  override get operations() {
    return [
      this.dropConstraint({
        schema: 'public',
        table: 'projects',
        constraint: 'projects_ownerId_fkey',
        kind: 'foreignKey'
      }),
      this.dropIndex({
        schema: 'public',
        table: 'projects',
        index: 'projects_ownerId_idx_e2d0c1ef'
      }),
      this.dropConstraint({
        schema: 'public',
        table: 'projects',
        constraint: 'projects_name_ownerId_key'
      }),
      this.createTable({
        schema: 'public',
        table: 'project_members',
        columns: [
          col('createdAt', 'timestamptz', {
            notNull: true,
            default: fn('now()'),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' }
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('invited_by', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('joined_at', 'timestamptz', {
            notNull: true,
            default: fn('now()'),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' }
          }),
          col('project_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('role', 'text', {
            notNull: true,
            default: lit('USER'),
            codecRef: { codecId: 'pg/text@1' }
          }),
          col('updatedAt', 'timestamptz', {
            notNull: true,
            default: fn('now()'),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' }
          }),
          col('user_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } })
        ],
        constraints: [primaryKey(['id'])]
      }),
      this.addUnique({
        schema: 'public',
        table: 'project_members',
        constraint: 'project_members_project_id_user_id_key',
        columns: ['project_id', 'user_id']
      }),
      this.createIndex({
        schema: 'public',
        table: 'project_members',
        index: 'project_members_invited_by_idx_2ee9cf82',
        columns: ['invited_by']
      }),
      this.createIndex({
        schema: 'public',
        table: 'project_members',
        index: 'project_members_project_id_idx_6ad92603',
        columns: ['project_id']
      }),
      this.createIndex({
        schema: 'public',
        table: 'project_members',
        index: 'project_members_user_id_idx_6c952402',
        columns: ['user_id']
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'project_members',
        foreignKey: {
          name: 'project_members_project_id_fkey',
          columns: ['project_id'],
          references: { schema: 'public', table: 'projects', columns: ['id'] }
        }
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'project_members',
        foreignKey: {
          name: 'project_members_user_id_fkey',
          columns: ['user_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] }
        }
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'project_members',
        foreignKey: {
          name: 'project_members_invited_by_fkey',
          columns: ['invited_by'],
          references: { schema: 'public', table: 'users', columns: ['id'] }
        }
      }),
      rawSql({
        id: 'backfill.project_members.owners',
        label: 'Preserve existing project owners as OWNER members',
        operationClass: 'additive',
        target: { id: 'postgres', details: { schema: 'public', objectType: 'table', name: 'project_members' } },
        precheck: [],
        execute: [
          {
            description: 'Create OWNER memberships from the previous owner column',
            sql: `INSERT INTO public.project_members (id, project_id, user_id, role, invited_by, "createdAt", "updatedAt", joined_at)
            SELECT gen_random_uuid()::text, id, "ownerId", 'OWNER', created_by, "createdAt", "updatedAt", "createdAt" FROM public.projects
            ON CONFLICT (project_id, user_id) DO NOTHING`
          }
        ],
        postcheck: [
          {
            description: 'Every existing owner has an OWNER membership',
            sql: `SELECT NOT EXISTS (SELECT 1 FROM public.projects p WHERE NOT EXISTS (SELECT 1 FROM public.project_members m WHERE m.project_id = p.id AND m.user_id = p."ownerId" AND m.role = 'OWNER')) AS result`
          }
        ]
      }),
      this.dropColumn({ schema: 'public', table: 'projects', column: 'ownerId' })
    ]
  }
}

MigrationCLI.run(import.meta.url, M)
