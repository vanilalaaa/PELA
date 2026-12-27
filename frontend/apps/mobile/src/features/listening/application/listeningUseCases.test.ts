import type { OutboxFate } from '../../../core/application/outboxFate';
import { describe, expect, it, vi } from 'vitest';
import type { ListeningRepository } from './ListeningRepository';
import type { ListeningContentCache, ListeningOutbox } from './ListeningStores';
import { ListeningOpenError, createListeningUseCases, parseListeningClip } from './listeningUseCases';
import type { ListeningClip, ListeningResult, ListeningSubmitInput } from './types';

const clip: ListeningClip = {
  clipId: 'c1', title: 'T', topic: 'Travel', cefrLevel: 'A2', durationSec: 1, audioUrl: 'https://x/a.mp3?token=1', audioUrlExpiresAt: 'x', bestStars: null,
  questions: [
    { questionId: 'q1', type: 'choose_heard', text: 'x', options: ['a', 'b', 'c', 'd'], correctAnswer: 'B', evidenceLine: null, explanation: 'vi' },
    { questionId: 'q2', type: 'fill_blank', text: 'x ____', options: ['a', 'b', 'c', 'd'], correctAnswer: 'C', evidenceLine: null, explanation: 'vi' },
  ],
  transcript: [{ speaker: 'Linh', en: 'Hi', vi: 'Chào' }],
};
const input: ListeningSubmitInput = { sessionId: 's1', clipId: 'c1', answers: [{ questionId: 'q1', selectedAnswer: 'B' }, { questionId: 'q2', selectedAnswer: 'A' }] };
const graded: ListeningResult = { sessionId: 's1', clipId: 'c1', correctCount: 1, totalQuestions: 2, stars: 3, previousBest: 0, starsAdded: 3, completedAt: 'x', results: [], transcript: [] };

const offlineErr = Object.assign(new Error('net'), { status: 0 });
const serverErr = Object.assign(new Error('boom'), { status: 503, code: 'SERVICE_UNAVAILABLE' });

function memoryStores() {
  const kv = new Map<string, unknown>();
  const rows = new Map<string, { input: ListeningSubmitInput; status: 'pending' | 'failed' | 'synced' }>();
  const results = new Map<string, ListeningResult>();
  const content: ListeningContentCache = {
    loadTopics: async (u, l) => kv.get(`t.${u}.${l}`),
    saveTopics: async (u, l, v) => void kv.set(`t.${u}.${l}`, v),
    loadClips: async (u, t, l) => kv.get(`cs.${u}.${t}.${l}`),
    saveClips: async (u, t, l, v) => void kv.set(`cs.${u}.${t}.${l}`, v),
    loadClip: async (u, id) => kv.get(`c.${u}.${id}`),
    saveClip: async (u, c) => void kv.set(`c.${u}.${c.clipId}`, c),
  };
  const outbox: ListeningOutbox = {
    enqueue: async (_u, i) => void (rows.has(i.sessionId) || rows.set(i.sessionId, { input: i, status: 'pending' })),
    pending: async () => [...rows.values()].filter((r) => r.status !== 'synced').map((r) => r.input),
    markSynced: async (_u, id, r) => void (results.set(id, r), (rows.get(id)!.status = 'synced')),
    markFailed: async (_u, id) => void (rows.get(id)!.status = 'failed'),
    discard: async (_u, id) => void rows.delete(id),
    result: async (_u, id) => results.get(id) ?? null,
  };
  return { content, outbox, rows };
}

function repo(over: Partial<ListeningRepository> = {}): ListeningRepository {
  return {
    listTopics: async () => [{ topic: 'Travel', clipCount: 1, completedCount: null, bestStars: null }],
    listClips: async () => [{ clipId: 'c1', title: 'T', orderIndex: 1, durationSec: 1, questionCount: 2, bestStars: null }],
    getClip: async () => clip,
    submit: async () => graded,
    ...over,
  };
}

describe('danh sách: dùng bản lưu khi lỗi mạng hoặc server', () => {
  it('tải được thì lưu lại; lỗi mạng thì trả bản đã lưu kèm stale', async () => {
    const stores = memoryStores();
    const fresh = createListeningUseCases(repo(), stores);
    expect(await fresh.listTopics('u1', 'A2')).toMatchObject({ stale: false, data: [{ topic: 'Travel' }] });
    const offline = createListeningUseCases(repo({ listTopics: async () => Promise.reject(offlineErr) }), stores);
    expect(await offline.listTopics('u1', 'A2')).toMatchObject({ stale: true, data: [{ topic: 'Travel' }] });
  });

  it('chưa có bản lưu thì ném lại lỗi gốc; lỗi 4xx không dùng bản lưu', async () => {
    const stores = memoryStores();
    const offline = createListeningUseCases(repo({ listClips: async () => Promise.reject(offlineErr) }), stores);
    await expect(offline.listClips('u1', 'Travel', 'A2')).rejects.toBe(offlineErr);
    await createListeningUseCases(repo(), stores).listClips('u1', 'Travel', 'A2');
    const bad = Object.assign(new Error('v'), { status: 422 });
    await expect(createListeningUseCases(repo({ listClips: async () => Promise.reject(bad) }), stores).listClips('u1', 'Travel', 'A2')).rejects.toBe(bad);
  });
});

describe('openClip', () => {
  it('lưu bài và tải sẵn audio; offline thì mở bản đã lưu', async () => {
    const stores = memoryStores();
    const prefetch = vi.fn(async () => undefined);
    const online = createListeningUseCases(repo(), stores, { prefetch });
    expect(await online.openClip('u1', 'c1')).toMatchObject({ stale: false, data: { clipId: 'c1' } });
    expect(prefetch).toHaveBeenCalledWith(['https://x/a.mp3?token=1']);
    const offline = createListeningUseCases(repo({ getClip: async () => Promise.reject(offlineErr) }), stores);
    expect(await offline.openClip('u1', 'c1')).toMatchObject({ stale: true, data: { clipId: 'c1' } });
  });

  it('offline mà chưa từng tải bài: lỗi mạng', async () => {
    const offline = createListeningUseCases(repo({ getClip: async () => Promise.reject(offlineErr) }), memoryStores());
    await expect(offline.openClip('u1', 'c1')).rejects.toMatchObject({ error: { kind: 'network' } });
  });

  it('404 CLIP_NOT_FOUND và audio pending:// đều là audio chưa sẵn sàng; không dùng bản lưu', async () => {
    const stores = memoryStores();
    await createListeningUseCases(repo(), stores).openClip('u1', 'c1');
    const notFound = Object.assign(new Error('nf'), { status: 404, code: 'CLIP_NOT_FOUND' });
    const gone = createListeningUseCases(repo({ getClip: async () => Promise.reject(notFound) }), stores);
    await expect(gone.openClip('u1', 'c1')).rejects.toMatchObject({ error: { kind: 'audioNotReady' } });
    const pending = createListeningUseCases(repo({ getClip: async () => ({ ...clip, audioUrl: 'pending://' }) }), stores);
    await expect(pending.openClip('u1', 'c1')).rejects.toBeInstanceOf(ListeningOpenError);
    await expect(pending.openClip('u1', 'c1')).rejects.toMatchObject({ error: { kind: 'audioNotReady' } });
  });

  it('prefetchClips bỏ qua bài lỗi và vẫn tải các bài còn lại', async () => {
    const stores = memoryStores();
    const getClip = vi.fn(async (id: string) => (id === 'bad' ? Promise.reject(offlineErr) : { ...clip, clipId: id }));
    await createListeningUseCases(repo({ getClip }), stores).prefetchClips('u1', ['bad', 'c2']);
    expect(await stores.content.loadClip('u1', 'c2')).toMatchObject({ clipId: 'c2' });
  });
});

describe('nộp đáp án: outbox trước, rồi gửi (BR-13, BR-23)', () => {
  it('online và server nhận: graded, outbox đã đồng bộ, lưu kết quả', async () => {
    const stores = memoryStores();
    const uc = createListeningUseCases(repo(), stores);
    expect(await uc.submit('u1', clip, input, true)).toEqual({ kind: 'graded', result: graded });
    expect(await uc.pendingCount('u1')).toBe(0);
    expect(await uc.result('u1', 's1')).toEqual(graded);
  });

  it('offline: vào hàng đợi, không gọi server, số câu đúng tạm tại máy', async () => {
    const submit = vi.fn(async () => graded);
    const stores = memoryStores();
    const uc = createListeningUseCases(repo({ submit }), stores);
    expect(await uc.submit('u1', clip, input, false)).toEqual({ kind: 'queued', provisional: { correct: 1, total: 2 }, error: { kind: 'network' } });
    expect(submit).not.toHaveBeenCalled();
    expect(await uc.pendingCount('u1')).toBe(1);
  });

  it('server lỗi: bài ở lại hàng đợi (failed), lần đồng bộ sau gửi lại cùng sessionId và báo đã xong', async () => {
    const submit = vi.fn<ListeningRepository['submit']>().mockRejectedValueOnce(serverErr).mockResolvedValue(graded);
    const stores = memoryStores();
    const uc = createListeningUseCases(repo({ submit }), stores);
    const synced: string[] = [];
    uc.onSynced((id) => synced.push(id));
    expect(await uc.submit('u1', clip, input, true)).toMatchObject({ kind: 'queued', error: { kind: 'unknown' } });
    expect(stores.rows.get('s1')?.status).toBe('failed');
    await uc.applySyncFate('u1', input, { kind: 'done', status: 'accepted', outcome: { starsEarned: 2 } });
    expect(submit).toHaveBeenLastCalledWith(input);
    expect(synced).toEqual(['s1']);
    expect(await uc.pendingCount('u1')).toBe(0);
    expect(await uc.result('u1', 's1')).toEqual(graded);
  });

  it('thiếu đáp án đúng (server cũ): hàng đợi không có kết quả tạm', async () => {
    const noKey = { ...clip, questions: clip.questions.map((q) => ({ ...q, correctAnswer: null, explanation: null })) };
    const uc = createListeningUseCases(repo(), memoryStores());
    expect(await uc.submit('u1', noKey, input, false)).toMatchObject({ kind: 'queued', provisional: null });
  });

  it.each([
    ['retry', { kind: 'retry', code: 'INTERNAL_ERROR' } as OutboxFate],
    ['unanswered', { kind: 'unanswered' } as OutboxFate],
  ])('sync push %s: giữ trong hàng đợi (failed), không gọi server, không báo', async (_name, fate) => {
    const submit = vi.fn(async () => graded);
    const stores = memoryStores();
    const uc = createListeningUseCases(repo({ submit }), stores);
    const seen: string[] = [];
    uc.onSynced((id) => seen.push(id));
    await uc.submit('u1', clip, input, false);
    await uc.applySyncFate('u1', input, fate);
    expect(stores.rows.get('s1')?.status).toBe('failed');
    expect(submit).not.toHaveBeenCalled();
    expect(seen).toEqual([]);
  });

  it('sync push xong nhưng lấy kết quả đầy đủ lỗi: giữ lại, không báo; hủy theo dõi thì không nhận nữa', async () => {
    const submit = vi.fn<ListeningRepository['submit']>().mockRejectedValueOnce(offlineErr).mockResolvedValue(graded);
    const stores = memoryStores();
    const uc = createListeningUseCases(repo({ submit }), stores);
    const seen: string[] = [];
    const off = uc.onSynced((id) => seen.push(id));
    await uc.submit('u1', clip, input, false);
    const done: OutboxFate = { kind: 'done', status: 'duplicate', outcome: null };
    await uc.applySyncFate('u1', input, done);
    expect(seen).toEqual([]);
    expect(await uc.pendingCount('u1')).toBe(1);
    off();
    await uc.applySyncFate('u1', input, done);
    expect(seen).toEqual([]);
    expect(await uc.pendingCount('u1')).toBe(0);
  });

  it('sync push từ chối vĩnh viễn: bỏ khỏi hàng đợi', async () => {
    const stores = memoryStores();
    const uc = createListeningUseCases(repo(), stores);
    await uc.submit('u1', clip, input, false);
    await uc.applySyncFate('u1', input, { kind: 'drop', code: 'OFFLINE_SESSION_EXPIRED', details: null });
    expect(await uc.pendingCount('u1')).toBe(0);
  });
});

describe('start', () => {
  it('sinh sessionId từ bộ sinh id và ghi thời điểm bắt đầu', () => {
    const uc = createListeningUseCases(repo(), memoryStores(), undefined, { newId: () => 'sess-1' }, () => new Date('2026-12-10T01:00:00Z'));
    const s = uc.start(clip);
    expect(s.sessionId).toBe('sess-1');
    expect(s.clipId).toBe('c1');
    expect(s.startedAt).toBe('2026-12-10T01:00:00.000Z');
    expect(s.index).toBe(0);
  });
});

describe('parseListeningClip', () => {
  it('bản lưu cũ chưa có transcript: coi như rỗng, các trường khác giữ nguyên', () => {
    const { transcript: _omit, ...old } = clip;
    expect(parseListeningClip(old, 'c1')).toEqual({ ...clip, transcript: [] });
  });
  it('giữ transcript khi có; sai clipId hoặc thiếu audio thì null', () => {
    expect(parseListeningClip(clip, 'c1')?.transcript).toEqual(clip.transcript);
    expect(parseListeningClip(clip, 'other')).toBeNull();
    expect(parseListeningClip({ ...clip, audioUrl: undefined }, 'c1')).toBeNull();
  });
});
