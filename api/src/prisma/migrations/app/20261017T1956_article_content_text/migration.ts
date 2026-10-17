#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/81212238671f64050f3d55df4b94835911e2141fac21909f52752adebc8294a5/contract';
import endContract from '../../snapshots/81212238671f64050f3d55df4b94835911e2141fac21909f52752adebc8294a5/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/f1c77bf8e2fe020dbfd7e468e9c37bb570111f5fc985ee2549b73b1f1b15e654/contract';
import startContract from '../../snapshots/f1c77bf8e2fe020dbfd7e468e9c37bb570111f5fc985ee2549b73b1f1b15e654/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'articles',
        column: col('contentText', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
