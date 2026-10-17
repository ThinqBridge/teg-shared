#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/7498c07cc23dcb21b4183eb64c72bc38f066791c8a70875df226697e6eeaff94/contract';
import startContract from '../../snapshots/7498c07cc23dcb21b4183eb64c72bc38f066791c8a70875df226697e6eeaff94/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/f578ea8b027ea9e0f03fe2029bd3b7df6d9182d082f29f9d778e71c6468c2896/contract';
import endContract from '../../snapshots/f578ea8b027ea9e0f03fe2029bd3b7df6d9182d082f29f9d778e71c6468c2896/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropCheckConstraint({
        schema: 'public',
        table: 'articles',
        constraint: 'articles_kind_check_e45d6b84',
      }),
      this.dropIndex({
        schema: 'public',
        table: 'articles',
        index: 'articles_kind_createdAt_idx_a3b548ae',
      }),
      this.dropColumn({ schema: 'public', table: 'articles', column: 'kind' }),
      this.createIndex({
        schema: 'public',
        table: 'articles',
        index: 'articles_createdAt_idx_9575dbd7',
        columns: ['createdAt'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
