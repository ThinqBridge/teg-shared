#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/193c9004a8e6471f8c756800bf7f8c4f05c8db7efbeb57c96e1cf7119e076e97/contract';
import startContract from '../../snapshots/193c9004a8e6471f8c756800bf7f8c4f05c8db7efbeb57c96e1cf7119e076e97/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/c353b589aee6b7480f3e837c5356eaacd7abdaaed7763b5a1aaa4c9ac4edafdf/contract';
import endContract from '../../snapshots/c353b589aee6b7480f3e837c5356eaacd7abdaaed7763b5a1aaa4c9ac4edafdf/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  fn,
  lit,
  primaryKey,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'links',
        columns: [
          col('active', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('attempts', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('createdAt', 'timestamptz', {
            notNull: true,
            default: fn('now()'),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('createdById', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('deletedAt', 'timestamptz', { codecRef: { codecId: 'pg/timestamptz-temporal@1' } }),
          col('deletedById', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('feedId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('lastAttempt', 'timestamptz', { codecRef: { codecId: 'pg/timestamptz-temporal@1' } }),
          col('status', 'text', {
            notNull: true,
            default: lit('PENDING'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('updatedAt', 'timestamptz', {
            notNull: true,
            default: fn('now()'),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('updatedById', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('url', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'links_status_check_b51d2871',
            `"status" IN ('PENDING', 'DONE', 'FAILED')`,
          ),
        ],
      }),
      this.createIndex({
        schema: 'public',
        table: 'links',
        index: 'links_createdById_idx_8bf640ed',
        columns: ['createdById'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'links',
        index: 'links_deletedById_idx_6409fd1e',
        columns: ['deletedById'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'links',
        index: 'links_feedId_idx_5ddb2f3b',
        columns: ['feedId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'links',
        index: 'links_updatedById_idx_d0517c24',
        columns: ['updatedById'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'links',
        foreignKey: {
          name: 'links_feedId_fkey',
          columns: ['feedId'],
          references: { schema: 'public', table: 'feeds', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'links',
        foreignKey: {
          name: 'links_createdById_fkey',
          columns: ['createdById'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'links',
        foreignKey: {
          name: 'links_updatedById_fkey',
          columns: ['updatedById'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'links',
        foreignKey: {
          name: 'links_deletedById_fkey',
          columns: ['deletedById'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
