import { describe, expect, it } from 'vitest';
import { createTestDatabase } from '../../../test/createTestDatabase';
import type { ChallengeSubmission } from '../application/challengeSession';
import { createWatermelonChallengeOutbox } from './WatermelonChallengeOutbox';

const sub = (sessionId: string, answer = 'x'): ChallengeSubmission => ({ sessionId, answers: [{ itemId: 'i1', answer, answeredAt: 'a' }] });
const LEGACY = (u: string) => `challenge.outbox.${u}`;

describe('WatermelonChallengeOutbox', () => {
  it('mỗi phiên một dòng (ghi lại cùng sessionId chỉ cập nhật đáp án), lọc theo user, giữ thứ tự', async () => {
    const db = createTestDatabase();
    const outbox = createWatermelonChallengeOutbox(async () => db);
    await outbox.enqueue('u1', sub('s1'));
    await outbox.enqueue('u1', sub('s2'));
    await outbox.enqueue('u1', sub('s1', 'y'));
    await outbox.enqueue('u2', sub('s3'));
    const pending = await outbox.pending('u1');
    expect(pending.map((p) => p.sessionId)).toEqual(['s1', 's2']);
    expect(pending[0]?.answers[0]?.answer).toBe('y');
    expect(await db.get('outbox').query().fetchCount()).toBe(3);
  });

  it('remove chỉ xoá đúng phiên đó; rejected giữ bản ghi nhưng không chờ gửi', async () => {
    const db = createTestDatabase();
    const outbox = createWatermelonChallengeOutbox(async () => db);
    await outbox.enqueue('u1', sub('s1'));
    await outbox.enqueue('u1', sub('s2'));
    await outbox.markRejected('u1', 's1', 'CHALLENGE_INCOMPLETE');
    expect((await outbox.pending('u1')).map((p) => p.sessionId)).toEqual(['s2']);
    expect(await outbox.rejectedCode('u1', 's1')).toBe('CHALLENGE_INCOMPLETE');
    expect(await outbox.rejectedCode('u1', 's2')).toBeNull();
    await outbox.remove('u1', 's2');
    expect(await outbox.pending('u1')).toEqual([]);
    expect(await outbox.rejectedCode('u1', 's1')).toBe('CHALLENGE_INCOMPLETE');
  });

  it('chuyển hàng chờ ở localStorage sang bảng outbox một lần rồi xoá khoá cũ', async () => {
    const db = createTestDatabase();
    await db.localStorage.set(LEGACY('u1'), [sub('s1'), { ...sub('s2'), rejectedCode: 'CHALLENGE_INCOMPLETE' }]);
    await db.localStorage.set(LEGACY('u2'), [sub('s9')]);
    const outbox = createWatermelonChallengeOutbox(async () => db);
    expect((await outbox.pending('u1')).map((p) => p.sessionId)).toEqual(['s1']);
    expect(await outbox.rejectedCode('u1', 's2')).toBe('CHALLENGE_INCOMPLETE');
    expect(await db.localStorage.get(LEGACY('u1'))).toBeUndefined();
    // Người dùng khác chưa mở app thì dữ liệu của họ còn nguyên.
    expect(await db.localStorage.get(LEGACY('u2'))).toBeDefined();
    // Mở lại: không nhân đôi.
    const again = createWatermelonChallengeOutbox(async () => db);
    expect(await again.pending('u1')).toHaveLength(1);
    expect(await db.get('outbox').query().fetchCount()).toBe(2);
  });

  it('khoá cũ hỏng thì bỏ, không làm hỏng hàng chờ', async () => {
    const db = createTestDatabase();
    await db.localStorage.set(LEGACY('u1'), { not: 'a list' });
    const outbox = createWatermelonChallengeOutbox(async () => db);
    expect(await outbox.pending('u1')).toEqual([]);
    expect(await db.localStorage.get(LEGACY('u1'))).toBeUndefined();
  });
});
