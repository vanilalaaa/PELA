import { describe, expect, it } from 'vitest';
import { canStartLevelUp, createLevelUseCases, inCooldown, levelChangeKind, levelGap, levelUpConflictOf, pickTarget, sortedOptions, startErrorOf, startGoal } from './levelUseCases';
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
  it('pickTarget: giữ cấp còn trong danh sách; cấp không còn thì lấy lượt dở, rồi cấp đầu danh sách', () => {
    expect(pickTarget('A2', overview)).toBe('A2');
    expect(pickTarget(null, overview)).toBe('B2');
    // Cấp đã lên B2 ở thiết bị khác: B2 không còn trong tùy chọn mới.
    const moved: LevelOverview = { ...overview, currentLevel: 'B2', options: [{ cefrLevel: 'C1', direction: 'up' }, { cefrLevel: 'B1', direction: 'down' }] };
    expect(pickTarget('B2', moved)).toBe('C1');
    expect(pickTarget('B2', { ...moved, inProgress: { attemptId: 'x', targetLevel: 'C1' } })).toBe('C1');
    expect(pickTarget('A1', { ...moved, inProgress: { attemptId: 'x', targetLevel: 'B1' } })).toBe('B1');
    expect(pickTarget('B2', { ...moved, options: [] })).toBeNull();
  });
  it('startGoal: lượt dở thắng khi bắt đầu thường; "Làm tiếp" mở đúng cấp server báo', () => {
    expect(startGoal({ inProgressTarget: null, target: 'B2' })).toBe('B2');
    expect(startGoal({ inProgressTarget: null, explicit: 'C1', target: 'B2' })).toBe('C1');
    // Lượt trên máy thuộc B2, server báo lượt dở của C1.
    expect(startGoal({ inProgressTarget: 'B2', explicit: 'C1', target: 'B2' })).toBe('B2');
    expect(startGoal({ inProgressTarget: 'B2', explicit: 'C1', target: 'B2', resume: true })).toBe('C1');
    expect(startGoal({ inProgressTarget: null, target: null })).toBeNull();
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

describe('bắt đầu bài lên cấp: lỗi 409/422/503 (D4)', () => {
  const conflict = (details: unknown) => ({ status: 409, code: 'LEVEL_UP_CONFLICT', details });

  it('levelUpConflictOf: details null, thiếu trường hoặc sai kiểu thì trường đó null', () => {
    expect(levelUpConflictOf(conflict({ attemptId: 'a9', targetLevel: 'C1' }))).toEqual({ attemptId: 'a9', targetLevel: 'C1' });
    expect(levelUpConflictOf(conflict(null))).toEqual({ attemptId: null, targetLevel: null });
    expect(levelUpConflictOf(conflict({ targetLevel: 'Z9', attemptId: 7 }))).toEqual({ attemptId: null, targetLevel: null });
    expect(levelUpConflictOf({ status: 409, code: 'COOLDOWN_ACTIVE' })).toBeNull();
  });

  it('startErrorOf: có cấp → Làm tiếp; không có cấp hoặc LEVEL_UP_RETRY → lỗi chung; 503, 422, mất mạng có loại riêng', () => {
    expect(startErrorOf(conflict({ targetLevel: 'C1' }))).toEqual({ kind: 'inProgress', level: 'C1' });
    expect(startErrorOf(conflict(null))).toEqual({ kind: 'unknown' });
    expect(startErrorOf({ status: 409, code: 'LEVEL_UP_RETRY', details: null })).toEqual({ kind: 'unknown' });
    expect(startErrorOf({ status: 503, code: 'LEVEL_UP_UNAVAILABLE', details: { targetLevel: 'C2' } })).toEqual({ kind: 'unavailable' });
    expect(startErrorOf({ status: 422, code: 'INVALID_TARGET_LEVEL' })).toEqual({ kind: 'staleTarget' });
    expect(startErrorOf({ status: 0 })).toEqual({ kind: 'network' });
    expect(startErrorOf(new Error('x'))).toEqual({ kind: 'unknown' });
  });

  function repoWithOpen(open: { attemptId: string; targetLevel: 'B2' | 'C1' } | null, details: (o: { attemptId: string; targetLevel: string }) => unknown) {
    const calls: string[] = [];
    let saved: unknown = null;
    const store = { load: async () => saved, save: async (_u: string, p: unknown) => void (saved = JSON.parse(JSON.stringify(p))), clear: async () => void (saved = null) };
    const repo = {
      getOverview: async () => overview,
      startLevelUpTest: async (goal: 'B2' | 'C1') => {
        calls.push(goal);
        if (open && open.targetLevel !== goal) throw conflict(details(open));
        return { ...test(open?.attemptId ?? 'new'), targetLevel: goal };
      },
      submitLevelUpTest: async () => {
        throw new Error('unused');
      },
      moveDown: async () => overview,
    };
    return { uc: createLevelUseCases(repo as never, store, () => Date.parse(T)), calls };
  }

  it('có attemptId và targetLevel: mở thẳng lượt đang dở (gọi lại với cấp của lượt đó)', async () => {
    const { uc, calls } = repoWithOpen({ attemptId: 'open-1', targetLevel: 'C1' }, (o) => o);
    const p = await uc.start('u', 'B2');
    expect(calls).toEqual(['B2', 'C1']);
    expect(p.test).toMatchObject({ attemptId: 'open-1', targetLevel: 'C1' });
  });

  it('chỉ có targetLevel hoặc details null: không tự mở, ném lỗi để màn chọn câu', async () => {
    const only = repoWithOpen({ attemptId: 'open-1', targetLevel: 'C1' }, (o) => ({ targetLevel: o.targetLevel }));
    await expect(only.uc.start('u', 'B2')).rejects.toMatchObject({ code: 'LEVEL_UP_CONFLICT' });
    expect(only.calls).toEqual(['B2']);
    const none = repoWithOpen({ attemptId: 'open-1', targetLevel: 'C1' }, () => null);
    const e = await none.uc.start('u', 'B2').catch((x: unknown) => x);
    expect(startErrorOf(e)).toEqual({ kind: 'unknown' });
    expect(none.calls).toEqual(['B2']);
  });
});
