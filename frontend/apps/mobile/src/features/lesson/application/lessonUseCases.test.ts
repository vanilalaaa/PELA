import { describe, expect, it } from 'vitest';
import lessonFixture from '@pela/fixtures/mock/lesson.json';
import { createLessonUseCases, LessonOpenError } from './lessonUseCases';
import { answerCurrent, completeCard, currentItem, isFinished, type LessonSessionState } from './lessonSession';
import type { LessonContentCache, LessonOutbox, LessonProgressStore } from './LessonStores';
import type { LessonRepository } from './LessonRepository';
import type { LessonContent, LessonResult, LessonSubmitInput } from './types';

const content = lessonFixture.lesson as unknown as LessonContent;
const RESULT: LessonResult = { lessonId: content.lessonId, correctCount: 6, totalCount: 6, starsEarned: 5, starsAdded: 5 };

function setup(opts: { fail?: boolean; submitError?: unknown } = {}) {
  const calls = { get: 0, submit: [] as LessonSubmitInput[] };
  let fail = opts.fail ?? false;
  let expired = false;
  let incomplete = false;
  const submitError = opts.submitError;
  const repo: LessonRepository = {
    getLesson: async () => {
      calls.get += 1;
      if (fail) throw { status: 0 };
      return content;
    },
    submit: async (input) => {
      if (fail) throw { status: 0, code: 'NETWORK_ERROR' };
      if (expired) throw { status: 422, code: 'OFFLINE_SESSION_EXPIRED' };
      if (incomplete) throw { status: 422, code: 'LESSON_INCOMPLETE' };
      if (submitError) throw submitError;
      calls.submit.push(input);
      return RESULT;
    },
  };
  const contentMap = new Map<string, unknown>();
  const progressMap = new Map<string, unknown>();
  const out = new Map<string, { input: LessonSubmitInput; status: string; result: LessonResult | null }>();
  const cache: LessonContentCache = { load: async (u, l) => contentMap.get(`${u}:${l}`) ?? null, save: async (u, c) => void contentMap.set(`${u}:${c.lessonId}`, c) };
  const progress: LessonProgressStore = {
    load: async (u, l) => progressMap.get(`${u}:${l}`) ?? null,
    save: async (u, l, s) => void progressMap.set(`${u}:${l}`, JSON.parse(JSON.stringify(s))),
    clear: async (u, l) => void progressMap.delete(`${u}:${l}`),
  };
  const outbox: LessonOutbox = {
    enqueue: async (_u, input) => void out.set(input.sessionId, { input, status: 'pending', result: null }),
    pending: async () => [...out.values()].filter((r) => r.status !== 'synced' && r.status !== 'rejected').map((r) => r.input),
    markSynced: async (_u, id, result) => void out.set(id, { ...out.get(id)!, status: 'synced', result }),
    markFailed: async (_u, id) => void out.set(id, { ...out.get(id)!, status: 'failed' }),
    isRejected: async (_u, id) => out.get(id)?.status === 'rejected',
    markRejected: async (_u, id) => void out.set(id, { ...out.get(id)!, status: 'rejected' }),
    discard: async (_u, id) => void out.delete(id),
    result: async (_u, id) => out.get(id)?.result ?? null,
  };
  let n = 0;
  const prefetched: string[] = [];
  const uc = createLessonUseCases(repo, { content: cache, progress, outbox }, { newId: () => `sess-${++n}` }, () => new Date('2026-11-26T10:00:00Z'), {
    prefetch: async (urls) => void prefetched.push(...urls),
  });
  return { uc, calls, out, progressMap, prefetched, setFail: (v: boolean) => (fail = v), setExpired: (v: boolean) => (expired = v), setIncomplete: (v: boolean) => (incomplete = v) };
}

function finishAll(s: LessonSessionState) {
  let st = s;
  while (!isFinished(st)) {
    const item = currentItem(st, content)!;
    st = item.kind === 'card' ? completeCard(st) : answerCurrent(st, content, item.correctAnswer, 'T').state;
  }
  return st;
}

describe('lessonUseCases', () => {
  it('open online: tải, lưu cache, tạo phiên mới có sessionId từ IdGenerator', async () => {
    const { uc } = setup();
    const o = await uc.open('u1', content.lessonId, true);
    expect(o).toMatchObject({ resumed: false, session: { sessionId: 'sess-1' } });
  });

  it('Resume: thoát giữa bài rồi mở lại (kể cả offline) học tiếp đúng mục', async () => {
    const { uc, setFail } = setup();
    const o = await uc.open('u1', content.lessonId, true);
    const moved = completeCard(completeCard(o.session));
    await uc.saveProgress('u1', moved);
    setFail(true);
    const again = await uc.open('u1', content.lessonId, false);
    expect(again.resumed).toBe(true);
    expect(again.session.queue[0]).toBe(moved.queue[0]);
  });

  it('offline chưa có cache → lỗi offline; có cache → phiên mới từ cache', async () => {
    const { uc, setFail } = setup();
    await expect(uc.open('u1', content.lessonId, false)).rejects.toEqual(new LessonOpenError('offline'));
    await uc.prefetch('u1', content.lessonId);
    setFail(true);
    const o = await uc.open('u1', content.lessonId, false);
    expect(o.resumed).toBe(false);
  });

  it('prefetch: lưu nội dung và tải sẵn audio câu nghe', async () => {
    const { uc, prefetched } = setup();
    await uc.prefetch('u1', content.lessonId);
    expect(prefetched).toEqual(['mock://audio/uncle']);
  });

  it('hasContent: false trước khi tải, true sau khi tải sẵn; theo từng người học', async () => {
    const { uc } = setup();
    expect(await uc.hasContent('u1', content.lessonId)).toBe(false);
    await uc.prefetch('u1', content.lessonId);
    expect(await uc.hasContent('u1', content.lessonId)).toBe(true);
    expect(await uc.hasContent('u2', content.lessonId)).toBe(false);
  });

  it('finish online: ghi outbox, nộp, đánh dấu synced, xoá phiên dở', async () => {
    const { uc, calls, out, progressMap } = setup();
    const o = await uc.open('u1', content.lessonId, true);
    const f = await uc.finish('u1', o.content, finishAll(o.session), true);
    expect(f).toMatchObject({ correct: 6, total: 6, provisionalStars: 5, server: RESULT });
    expect(calls.submit).toHaveLength(1);
    expect(calls.submit[0]?.completedAt).toBeNull(); // giờ server (K36)
    expect(out.get(f.sessionId)?.status).toBe('synced');
    expect(progressMap.size).toBe(0);
  });

  it('finish offline: sao tạm tính, còn trong outbox với giờ thiết bị; push xong (done) thì lưu kết quả chuẩn và báo onSynced', async () => {
    const { uc, out } = setup();
    const o = await uc.open('u1', content.lessonId, true);
    const f = await uc.finish('u1', o.content, finishAll(o.session), false);
    expect(f.server).toBeNull();
    expect(out.get(f.sessionId)?.status).toBe('pending');
    const input = out.get(f.sessionId)?.input;
    expect(input).toMatchObject({ sessionId: f.sessionId, completedAt: '2026-11-26T10:00:00.000Z' });
    const seen: [string, number][] = [];
    uc.onSynced((id, r) => seen.push([id, r.starsEarned]));
    await uc.applySyncFate('u1', input!, { kind: 'done', status: 'accepted', outcome: { correctCount: 5, totalCount: 6, starsEarned: 4, starsAdded: 4 } });
    expect(await uc.result('u1', f.sessionId)).toEqual({ lessonId: content.lessonId, correctCount: 5, totalCount: 6, starsEarned: 4, starsAdded: 4 });
    expect(seen).toEqual([[f.sessionId, 4]]);
    expect(await uc.pendingCount('u1')).toBe(0);
  });

  it('duplicate cũng là done: lưu outcome của server (sao cộng thêm 0)', async () => {
    const { uc, out } = setup();
    const o = await uc.open('u1', content.lessonId, true);
    const f = await uc.finish('u1', o.content, finishAll(o.session), false);
    const input = out.get(f.sessionId)?.input;
    await uc.applySyncFate('u1', input!, { kind: 'done', status: 'duplicate', outcome: { correctCount: 6, totalCount: 6, starsEarned: 5, starsAdded: 0 } });
    expect(await uc.result('u1', f.sessionId)).toMatchObject({ starsEarned: 5, starsAdded: 0 });
  });

  it('nộp lỗi mạng: giữ trong outbox (failed); retry và unanswered cũng giữ lại để gửi lần sau', async () => {
    const { uc, setFail, out } = setup();
    const o = await uc.open('u1', content.lessonId, true);
    setFail(true);
    const f = await uc.finish('u1', o.content, finishAll(o.session), true);
    expect(f.server).toBeNull();
    expect(out.get(f.sessionId)?.status).toBe('failed');
    const input = out.get(f.sessionId)?.input;
    await uc.applySyncFate('u1', input!, { kind: 'retry', code: 'SERVICE_UNAVAILABLE' });
    await uc.applySyncFate('u1', input!, { kind: 'unanswered' });
    expect(out.get(f.sessionId)?.status).toBe('failed');
    expect(await uc.pendingCount('u1')).toBe(1);
  });

  it('nộp quá hạn (K36, drop OFFLINE_SESSION_EXPIRED): bỏ khỏi outbox, báo onExpired', async () => {
    const { uc, out } = setup();
    const o = await uc.open('u1', content.lessonId, true);
    const f = await uc.finish('u1', o.content, finishAll(o.session), false);
    const seen: string[] = [];
    const off = uc.onExpired((id) => seen.push(id));
    const input = out.get(f.sessionId)?.input;
    await uc.applySyncFate('u1', input!, { kind: 'drop', code: 'OFFLINE_SESSION_EXPIRED', details: null });
    off();
    expect(seen).toEqual([f.sessionId]);
    expect(out.size).toBe(0);
  });

  it('drop mã khác (LESSON_LOCKED, LESSON_INCOMPLETE): rejected, báo onRejected, giữ dòng để người học thấy, không gửi lại', async () => {
    const { uc, out } = setup();
    const o = await uc.open('u1', content.lessonId, true);
    const f = await uc.finish('u1', o.content, finishAll(o.session), false);
    const seen: string[] = [];
    uc.onRejected((id) => seen.push(id));
    const input = out.get(f.sessionId)?.input;
    await uc.applySyncFate('u1', input!, { kind: 'drop', code: 'LESSON_LOCKED', details: null });
    expect(out.get(f.sessionId)?.status).toBe('rejected');
    expect(await uc.isRejected('u1', f.sessionId)).toBe(true);
    expect(await uc.pendingCount('u1')).toBe(0);
    expect(seen).toEqual([f.sessionId]);
  });

  it('LESSON_INCOMPLETE khi nộp ngay: rejected, báo một lần', async () => {
    const { uc, setIncomplete, out } = setup();
    const o = await uc.open('u1', content.lessonId, true);
    const seen: string[] = [];
    const off = uc.onRejected((id) => seen.push(id));
    setIncomplete(true);
    const f = await uc.finish('u1', o.content, finishAll(o.session), true);
    expect(f.server).toBeNull();
    expect(out.get(f.sessionId)?.status).toBe('rejected');
    expect(await uc.pendingCount('u1')).toBe(0);
    off();
    expect(seen).toEqual([f.sessionId]);
  });

  it('422 mã khác (VALIDATION_FAILED) khi nộp ngay cũng là lỗi vĩnh viễn: rejected, báo', async () => {
    const { uc, out, calls } = setup({ submitError: { status: 422, code: 'VALIDATION_FAILED' } });
    const o = await uc.open('u1', content.lessonId, true);
    const seen: string[] = [];
    uc.onRejected((id) => seen.push(id));
    const f = await uc.finish('u1', o.content, finishAll(o.session), true);
    expect(out.get(f.sessionId)?.status).toBe('rejected');
    expect(seen).toEqual([f.sessionId]);
    expect(calls.submit).toHaveLength(0);
  });

  it('localProgress: chỉ bài có phiên dở, câu đã qua / tổng câu', async () => {
    const { uc } = setup();
    const o = await uc.open('u1', content.lessonId, true);
    let s = completeCard(completeCard(o.session));
    s = answerCurrent(s, content, (currentItem(s, content) as { correctAnswer: string }).correctAnswer, 'T').state;
    await uc.saveProgress('u1', s);
    expect(await uc.localProgress('u1', [content.lessonId, 'other'])).toEqual({ [content.lessonId]: { passed: 1, total: 6 } });
  });
});
