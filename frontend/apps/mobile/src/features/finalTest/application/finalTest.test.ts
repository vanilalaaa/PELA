import { describe, expect, it } from 'vitest';
import { answer, isLast, mergeWithServer, newProgress, next, parseFinalTestProgress, toSubmitAnswers } from './finalTestProgress';
import { attemptsLeft, audioMissing, createFinalTestUseCases, isFailedLock, isNotOpen, missingToPass, outcome } from './finalTestUseCases';
import type { FinalTestPaper, FinalTestResult, FinalTestStatus } from './types';

const q = (id: string) => ({ questionId: id, vocabId: 'v', type: 'mcq' as const, prompt: 'p', options: ['a', 'b'], audioUrl: null, hint: null, answerLength: null });
const paper = (attemptId = 'att-1'): FinalTestPaper => ({ attemptId, topicId: 't1', questions: [q('q1'), q('q2'), q('q3')] });
const status = (over: Partial<FinalTestStatus> = {}): FinalTestStatus => ({
  topicId: 't1', topicName: 'Family', topicOrder: 2, questionCount: 20, passPercent: 80, unlockCycle: 0,
  attemptsUsed: 1, attemptsAllowed: 3, locked: false, lockReason: null, starsEarnedSinceLock: 0, starsRequiredToUnlock: 30, passed: false, recommendedLessons: [], ...over,
});

describe('câu nghe thiếu audio (API-63)', () => {
  const listen = (id: string, audioUrl: string | null) => ({ ...q(id), type: 'listen_choose' as const, audioUrl });
  const twenty = (): FinalTestPaper => ({
    attemptId: 'att-1',
    topicId: 't1',
    questions: Array.from({ length: 20 }, (_, i) => (i % 5 === 0 ? listen(`q${i}`, i % 10 === 0 ? 'mock://audio/x' : null) : q(`q${i}`))),
  });
  it('chỉ câu nghe không có audioUrl mới bị đánh dấu thiếu', () => {
    expect(audioMissing(listen('a', null))).toBe(true);
    expect(audioMissing(listen('b', ''))).toBe(true);
    expect(audioMissing(listen('c', 'mock://audio/x'))).toBe(false);
    expect(audioMissing({ ...q('d'), audioUrl: null })).toBe(false);
  });
  it('đủ 20 câu: câu thiếu audio vẫn làm và vẫn nộp được', () => {
    let p = newProgress(twenty());
    expect(p.paper.questions).toHaveLength(20);
    expect(p.paper.questions.filter(audioMissing)).toHaveLength(2);
    p = answer(p, 'q5', 'a', 'T');
    expect(toSubmitAnswers(p).map((a) => a.questionId)).toEqual(['q5']);
  });
});

describe('isNotOpen', () => {
  it('chỉ lessons_incomplete là chưa mở', () => {
    expect(isNotOpen({ lockReason: 'lessons_incomplete' })).toBe(true);
    expect(isNotOpen({ lockReason: 'final_test_failed' })).toBe(false);
    expect(isNotOpen({ lockReason: 'ly_do_la' })).toBe(false);
    expect(isNotOpen({ lockReason: null })).toBe(false);
  });
});

describe('isFailedLock', () => {
  it('chỉ final_test_failed là khóa do trượt hết lượt', () => {
    expect(isFailedLock({ lockReason: 'final_test_failed' })).toBe(true);
    expect(isFailedLock({ lockReason: 'lessons_incomplete' })).toBe(false);
    expect(isFailedLock({ lockReason: null })).toBe(false);
  });
});

describe('finalTestProgress', () => {
  it('không sang câu khi chưa trả lời; không quay lại; câu cuối', () => {
    let p = newProgress(paper());
    expect(next(p).index).toBe(0);
    p = next(answer(p, 'q1', 'a', 'T'));
    expect(p.index).toBe(1);
    p = next(answer(p, 'q2', 'b', 'T'));
    expect(isLast(p)).toBe(true);
    expect(next(answer(p, 'q3', 'a', 'T')).index).toBe(2);
  });
  it('nộp theo thứ tự câu, bỏ câu chưa làm', () => {
    const p = answer(answer(newProgress(paper()), 'q3', 'a', 'T'), 'q1', 'b', 'T');
    expect(toSubmitAnswers(p).map((a) => a.questionId)).toEqual(['q1', 'q3']);
  });
  it('B2: server trả lại cùng lượt → giữ đáp án và vị trí; lượt khác → bắt đầu lại', () => {
    const local = next(answer(newProgress(paper()), 'q1', 'a', 'T'));
    expect(mergeWithServer(local, paper())).toMatchObject({ index: 1, answers: { q1: { answer: 'a' } } });
    expect(mergeWithServer(local, paper('att-2'))).toMatchObject({ index: 0, answers: {} });
    expect(mergeWithServer(null, paper()).index).toBe(0);
  });
  it('parse: từ chối khác Topic / chỉ số ngoài phạm vi / hỏng', () => {
    const p = newProgress(paper());
    expect(parseFinalTestProgress(JSON.parse(JSON.stringify(p)), 't1')).toEqual(p);
    expect(parseFinalTestProgress(p, 't2')).toBeNull();
    expect(parseFinalTestProgress({ ...p, index: 9 }, 't1')).toBeNull();
    expect(parseFinalTestProgress('x', 't1')).toBeNull();
  });
});

describe('finalTestUseCases', () => {
  it('lượt còn theo server (không hard-code 3); khoá → 0', () => {
    expect(attemptsLeft(status({ attemptsUsed: 1, attemptsAllowed: 3 }))).toBe(2);
    expect(attemptsLeft(status({ attemptsUsed: 0, attemptsAllowed: 1 }))).toBe(1);
    expect(attemptsLeft(status({ locked: true }))).toBe(0);
  });
  it('outcome: đạt / trượt còn lượt / hết lượt khoá', () => {
    expect(outcome({ passed: true, status: status() })).toBe('passed');
    expect(outcome({ passed: false, status: status({ attemptsUsed: 2 }) })).toBe('retry');
    expect(outcome({ passed: false, status: status({ attemptsUsed: 3, locked: true }) })).toBe('locked');
  });
  it('missingToPass: ngưỡng từ server', () => {
    expect(missingToPass(14, 20, 80)).toBe(2);
    expect(missingToPass(16, 20, 80)).toBe(0);
    expect(missingToPass(5, 7, 80)).toBe(1);
  });

  function setup(fail?: { status: number; code?: string }) {
    const saved = new Map<string, unknown>();
    const store = {
      load: async (u: string, t: string) => saved.get(`${u}:${t}`) ?? null,
      save: async (u: string, t: string, p: unknown) => void saved.set(`${u}:${t}`, JSON.parse(JSON.stringify(p))),
      clear: async (u: string, t: string) => void saved.delete(`${u}:${t}`),
    };
    const result = { passed: true, status: status() } as FinalTestResult;
    let err = fail;
    const repo = {
      getStatus: async () => status(),
      start: async () => paper(),
      submit: async () => {
        if (err) throw err;
        return result;
      },
    };
    return { uc: createFinalTestUseCases(repo, store), saved, clearErr: () => (err = undefined) };
  }

  it('start giữ đáp án đã lưu khi server trả cùng lượt (thoát ra không lấy được bộ câu mới)', async () => {
    const { uc } = setup();
    const p = await uc.start('u', 't1');
    await uc.saveProgress('u', next(answer(p, 'q1', 'a', 'T')));
    const again = await uc.start('u', 't1');
    expect(again).toMatchObject({ index: 1, paper: { attemptId: 'att-1' } });
  });
  it('nộp lỗi mạng giữ tiến độ; 409 xoá; thành công xoá', async () => {
    const net = setup({ status: 0 });
    const p = await net.uc.start('u', 't1');
    await expect(net.uc.submit('u', p)).rejects.toMatchObject({ status: 0 });
    expect(await net.uc.resume('u', 't1')).not.toBeNull();
    net.clearErr();
    await net.uc.submit('u', p);
    expect(await net.uc.resume('u', 't1')).toBeNull();
    const conflict = setup({ status: 409, code: 'FINAL_TEST_CONFLICT' });
    const p2 = await conflict.uc.start('u', 't1');
    await expect(conflict.uc.submit('u', p2)).rejects.toMatchObject({ status: 409 });
    expect(await conflict.uc.resume('u', 't1')).toBeNull();
  });
});
