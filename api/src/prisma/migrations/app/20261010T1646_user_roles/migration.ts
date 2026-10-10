#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/2eaa907dc02cd1a0d67554cccfc0d28a9b2607cd668e2db41b8d6464d2431e00/contract';
import endContract from '../../snapshots/2eaa907dc02cd1a0d67554cccfc0d28a9b2607cd668e2db41b8d6464d2431e00/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/510c147561f349db55983e11f50ccdf08c5d56386474058a99c9a3684a0ed5a6/contract';
import startContract from '../../snapshots/510c147561f349db55983e11f50ccdf08c5d56386474058a99c9a3684a0ed5a6/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'users',
        column: col('role', 'text', {
          notNull: true,
          default: lit('USER'),
          codecRef: { codecId: 'pg/text@1' },
        }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
