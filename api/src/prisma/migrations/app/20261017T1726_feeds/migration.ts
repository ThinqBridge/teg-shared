#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/193c9004a8e6471f8c756800bf7f8c4f05c8db7efbeb57c96e1cf7119e076e97/contract'
import endContract from '../../snapshots/193c9004a8e6471f8c756800bf7f8c4f05c8db7efbeb57c96e1cf7119e076e97/contract.json' with { type: 'json' }
import type { Contract as Start } from '../../snapshots/e90f538eb77fb1c3b01681adc04f6f9e5e47ad290fc68e74f8bce60314727dc6/contract'
import startContract from '../../snapshots/e90f538eb77fb1c3b01681adc04f6f9e5e47ad290fc68e74f8bce60314727dc6/contract.json' with { type: 'json' }
import { Migration, MigrationCLI, col, fn, lit, primaryKey, rawSql } from '@prisma/orm-postgres/migration'

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract
  override readonly endContractJson = endContract

  override get operations() {
    return [
      // Renames keep existing project data; the planner would drop and re-add these columns.
      rawSql({
        id: 'rename.projects.camel_case',
        label: 'Rename project and project member columns to camelCase',
        operationClass: 'additive',
        target: { id: 'postgres', details: { schema: 'public', objectType: 'table', name: 'projects' } },
        precheck: [],
        execute: [
          {
            description: 'Rename projects columns, indexes and foreign keys',
            sql: `ALTER TABLE public.projects RENAME COLUMN created_by TO "createdById";
            ALTER TABLE public.projects RENAME COLUMN updated_by TO "updatedById";
            ALTER TABLE public.projects RENAME COLUMN deleted_by TO "deletedById";
            ALTER TABLE public.projects RENAME COLUMN deleted_at TO "deletedAt";
            ALTER INDEX public.projects_created_by_idx_e13bb8bf RENAME TO "projects_createdById_idx_8bf640ed";
            ALTER INDEX public.projects_updated_by_idx_65a72f86 RENAME TO "projects_updatedById_idx_d0517c24";
            ALTER INDEX public.projects_deleted_by_idx_60ab23a4 RENAME TO "projects_deletedById_idx_6409fd1e";
            ALTER TABLE public.projects RENAME CONSTRAINT projects_created_by_fkey TO "projects_createdById_fkey";
            ALTER TABLE public.projects RENAME CONSTRAINT projects_updated_by_fkey TO "projects_updatedById_fkey";
            ALTER TABLE public.projects RENAME CONSTRAINT projects_deleted_by_fkey TO "projects_deletedById_fkey"`
          },
          {
            description: 'Rename project_members columns, indexes and constraints',
            sql: `ALTER TABLE public.project_members RENAME COLUMN project_id TO "projectId";
            ALTER TABLE public.project_members RENAME COLUMN user_id TO "userId";
            ALTER TABLE public.project_members RENAME COLUMN invited_by TO "invitedById";
            ALTER TABLE public.project_members RENAME COLUMN joined_at TO "joinedAt";
            ALTER TABLE public.project_members RENAME CONSTRAINT project_members_project_id_user_id_key TO "project_members_projectId_userId_key";
            ALTER INDEX public.project_members_project_id_idx_6ad92603 RENAME TO "project_members_projectId_idx_a96e4d92";
            ALTER INDEX public.project_members_user_id_idx_6c952402 RENAME TO "project_members_userId_idx_a489d58a";
            ALTER INDEX public.project_members_invited_by_idx_2ee9cf82 RENAME TO "project_members_invitedById_idx_61689f37";
            ALTER TABLE public.project_members RENAME CONSTRAINT project_members_project_id_fkey TO "project_members_projectId_fkey";
            ALTER TABLE public.project_members RENAME CONSTRAINT project_members_user_id_fkey TO "project_members_userId_fkey";
            ALTER TABLE public.project_members RENAME CONSTRAINT project_members_invited_by_fkey TO "project_members_invitedById_fkey"`
          }
        ],
        postcheck: [
          {
            description: 'Renamed columns exist',
            sql: `SELECT count(*) = 8 AS result FROM information_schema.columns WHERE table_schema = 'public' AND (
              (table_name = 'projects' AND column_name IN ('createdById', 'updatedById', 'deletedById', 'deletedAt')) OR
              (table_name = 'project_members' AND column_name IN ('projectId', 'userId', 'invitedById', 'joinedAt')))`
          }
        ]
      }),
      this.createTable({
        schema: 'public',
        table: 'feeds',
        columns: [
          col('active', 'bool', { notNull: true, default: lit(true), codecRef: { codecId: 'pg/bool@1' } }),
          col('attempts', 'int4', { notNull: true, default: lit(0), codecRef: { codecId: 'pg/int4@1' } }),
          col('createdAt', 'timestamptz', {
            notNull: true,
            default: fn('now()'),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' }
          }),
          col('createdById', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('deletedAt', 'timestamptz', { codecRef: { codecId: 'pg/timestamptz-temporal@1' } }),
          col('deletedById', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('lastAttempt', 'timestamptz', { codecRef: { codecId: 'pg/timestamptz-temporal@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('rss', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz', {
            notNull: true,
            default: fn('now()'),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' }
          }),
          col('updatedById', 'text', { codecRef: { codecId: 'pg/text@1' } })
        ],
        constraints: [primaryKey(['id'])]
      }),
      this.createIndex({
        schema: 'public',
        table: 'feeds',
        index: 'feeds_createdById_idx_8bf640ed',
        columns: ['createdById']
      }),
      this.createIndex({
        schema: 'public',
        table: 'feeds',
        index: 'feeds_deletedById_idx_6409fd1e',
        columns: ['deletedById']
      }),
      this.createIndex({
        schema: 'public',
        table: 'feeds',
        index: 'feeds_updatedById_idx_d0517c24',
        columns: ['updatedById']
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'feeds',
        foreignKey: {
          name: 'feeds_createdById_fkey',
          columns: ['createdById'],
          references: { schema: 'public', table: 'users', columns: ['id'] }
        }
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'feeds',
        foreignKey: {
          name: 'feeds_updatedById_fkey',
          columns: ['updatedById'],
          references: { schema: 'public', table: 'users', columns: ['id'] }
        }
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'feeds',
        foreignKey: {
          name: 'feeds_deletedById_fkey',
          columns: ['deletedById'],
          references: { schema: 'public', table: 'users', columns: ['id'] }
        }
      })
    ]
  }
}

MigrationCLI.run(import.meta.url, M)
