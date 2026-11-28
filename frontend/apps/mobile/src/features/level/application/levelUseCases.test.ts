import { describe, expect, it } from 'vitest';
import { canStartLevelUp, createLevelUseCases, inCooldown, levelChangeKind, levelGap, sortedOptions } from './levelUseCases';
import { choose, next, newLevelUpProgress, parseLevelUpProgress, toSubmitAnswers } from './levelUpProgress';
import type { LevelOverview, LevelUpTest } from './types';

const T = '2026-11-27T10:00:00.000Z';
const overview: LevelOverview = {
  currentLevel: 'B1',
  options: [
    { cefrLevel: 'A1', direction: 'down' },
    { cefrLevel: 'C2', direction: 'up' },
    { cefrLevel: 'A2', direction: 'down' },
    { cefrLevel: 'B2', direction: 'up' },
  ],
  testConfig: { questionCount: 20, durationMinutes: 20, passPercent: 80, retryWaitDays: 7 },
  nextAttemptAt: null,
  inProgress: null,
  serverTime: T,
};
const q = (id: string) => ({ questionId: id, kind: 'meaning' as const, text: 'w', options: ['a', 'b', 'c'] });
const test = (attemptId = 'lu-1'): LevelUpTest => ({ attemptId, fromLevel: 'B1', targetLevel: 'B2', questions: [q('q1'), q('q2')], deadline: '2026-11-27T10:20:00.000Z', serverTime: T });

describe('level rules (BR-28, UC-25)', () => {
  it('lên / xuống / giữ nguyên; số bậc nhảy', () => {
    expect(levelChangeKind('A2', 'B2')).toBe('up');
    expect(levelChangeKind('B1', 'A1')).toBe('down');
    expect(levelChangeKind('C1', 'C1')).toBe('same');
    expect(levelGap('B1', 'C1')).toBe(2);
  });
  it('E3: thời gian chờ theo giờ server; có lượt dở thì không bắt đầu lượt mới', () => {
    expect(inCooldown({ nextAttemptAt: '2026-11-30T10:00:00.000Z', serverTime: T })).toBe(true);
    expect(inCooldown({ nextAttemptAt: '2026-11-26T10:00:00.000Z', serverTime: T })).toBe(false);
    expect(canStartLevelUp(overview)).toBe(true);
    expect(canStartLevelUp({ ...overview, inProgress: { attemptId: 'x', targetLevel: 'B2' } })).toBe(false);
  });
  it('Select: cấp cao hơn trước (gần nhất lên đầu), rồi cấp thấp hơn', () => {
    expect(sortedOptions(overview).map((o) => o.cefrLevel)).toEqual(['B2', 'C2', 'A2', 'A1']);
  });
});

describe('levelUpProgress', () => {
  it('không bỏ qua câu, không quay lại; câu chưa làm không gửi (E2)', () => {
    let p = newLevelUpProgress(test(), 0);
    expect(next(p).index).toBe(0);
    p = next(choose(p, 1));
    expect(p.index).toBe(1);
    expect(toSubmitAnswers(p)).toEqual([{ questionId: 'q1', answer: 'b' }]);
    expect(parseLevelUpProgress(JSON.parse(JSON.stringify(p)))).toEqual(p);
    expect(parseLevelUpProgress({ ...p, index: 5 })).toBeNull();
  });
});

describe('levelUseCases', () => {
  function setup(err?: unknown) {
    let saved: unknown = null;
    const store = { load: async () => saved, save: async (_u: string, p: unknown) => void (saved = JSON.parse(JSON.stringify(p))), clear: async () => void (saved = null) };
    let e = err;
    const repo = {
      getOverview: async () => overview,
      startLevelUpTest: async () => test(),
      submitLevelUpTest: async () => {
        if (e) throw e;
        return { attemptId: 'lu-1', fromLevel: 'B1' as const, targetLevel: 'B2' as const, score: 90, correctCount: 18, totalCount: 20, passPercent: 80, passed: true, newLevel: 'B2' as const, nextAttemptAt: null };
      },
      moveDown: async () => overview,
    };
    const changed = { n: 0 };
    const uc = createLevelUseCases(repo, store, () => Date.parse('2026-11-27T10:00:30.000Z'), async () => void changed.n++);
    return { uc, changed, getSaved: () => saved, clearErr: () => (e = undefined) };
  }
  it('start lưu tiến độ, bù lệch giờ; start lại (cùng lượt) giữ đáp án', async () => {
    const { uc } = setup();
    const p = await uc.start('u', 'B2');
    expect(p.offsetMs).toBe(-30_000);
    await uc.saveProgress('u', next(choose(p, 0)));
    expect((await uc.start('u', 'B2')).index).toBe(1);
  });
  it('đổi cấp thành công (đạt / xuống cấp) thì báo để bỏ ảnh chụp cấp cũ', async () => {
    const { uc, changed } = setup();
    await uc.submit('u', await uc.start('u', 'B2'));
    expect(changed.n).toBe(1);
    await uc.moveDown('A2');
    expect(changed.n).toBe(2);
  });
  it('hết giờ theo deadline server', async () => {
    const { uc } = setup();
    const p = await uc.start('u', 'B2');
    expect(uc.isExpired(p, Date.parse('2026-11-27T10:19:00.000Z'))).toBe(false);
    expect(uc.isExpired(p, Date.parse('2026-11-27T10:20:31.000Z'))).toBe(true);
  });
  it('nộp lỗi mạng giữ tiến độ; 409 (COOLDOWN_ACTIVE / đã chấm) xoá; thành công xoá', async () => {
    const net = setup({ status: 0 });
    const p = await net.uc.start('u', 'B2');
    await expect(net.uc.submit('u', p)).rejects.toMatchObject({ status: 0 });
    expect(net.getSaved()).not.toBeNull();
    net.clearErr();
    await net.uc.submit('u', p);
    expect(net.getSaved()).toBeNull();
    const cd = setup({ status: 409, code: 'COOLDOWN_ACTIVE' });
    const p2 = await cd.uc.start('u', 'B2');
    await expect(cd.uc.submit('u', p2)).rejects.toMatchObject({ code: 'COOLDOWN_ACTIVE' });
    expect(cd.getSaved()).toBeNull();
  });
});
