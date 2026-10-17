#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/7498c07cc23dcb21b4183eb64c72bc38f066791c8a70875df226697e6eeaff94/contract';
import endContract from '../../snapshots/7498c07cc23dcb21b4183eb64c72bc38f066791c8a70875df226697e6eeaff94/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/81212238671f64050f3d55df4b94835911e2141fac21909f52752adebc8294a5/contract';
import startContract from '../../snapshots/81212238671f64050f3d55df4b94835911e2141fac21909f52752adebc8294a5/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [this.dropColumn({ schema: 'public', table: 'articles', column: 'ideaText' })];
  }
}

MigrationCLI.run(import.meta.url, M);
