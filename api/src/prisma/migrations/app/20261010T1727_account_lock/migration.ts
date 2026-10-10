#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/07b5a849319340b695348b4f32da435507a53847c7559727dc8f5bae15ddc19b/contract';
import endContract from '../../snapshots/07b5a849319340b695348b4f32da435507a53847c7559727dc8f5bae15ddc19b/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/2eaa907dc02cd1a0d67554cccfc0d28a9b2607cd668e2db41b8d6464d2431e00/contract';
import startContract from '../../snapshots/2eaa907dc02cd1a0d67554cccfc0d28a9b2607cd668e2db41b8d6464d2431e00/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'users',
        column: col('locked', 'bool', {
          notNull: true,
          default: lit(false),
          codecRef: { codecId: 'pg/bool@1' },
        }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
