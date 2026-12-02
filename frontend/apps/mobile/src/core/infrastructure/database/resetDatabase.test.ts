import { describe, expect, it } from 'vitest';
import type { Database } from '@nozbe/watermelondb';
import { createTestDatabase } from '../../../test/createTestDatabase';
import { resetLocalDatabase } from './resetDatabase';
import type { Outbox } from './models';

describe('resetLocalDatabase', () => {
  it('xóa bảng outbox và localStorage', async () => {
    const db: Database = createTestDatabase();
    await db.write(async () => {
      await db.get<Outbox>('outbox').create((o) => {
        o.userId = 'u1';
        o.entityTable = 'challenge_session';
        o.entityId = 's1';
        o.operation = 'create';
        o.payload = { a: 1 };
        o.status = 'pending';
        o.retryCount = 0;
      });
    });
    await db.localStorage.set('profile.snapshot', { fullName: 'A' });
    expect(await db.get('outbox').query().fetchCount()).toBe(1);

    await resetLocalDatabase(db);

    expect(await db.get('outbox').query().fetchCount()).toBe(0);
    expect(await db.localStorage.get('profile.snapshot')).toBeUndefined();
  });
});
