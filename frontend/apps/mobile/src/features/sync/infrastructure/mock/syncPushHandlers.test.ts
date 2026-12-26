import { describe, expect, it } from 'vitest';
import { createFakeServer } from '../../../../core/infrastructure/fakeServer';
import { BASE_STAR_TOTAL } from '../../../../core/infrastructure/fakeServer/learnerStats';
import { learningModel } from '../../../../core/infrastructure/fakeServer/learningModel';
import { createApiClient } from '../../../../core/infrastructure/http/createApiClient';
import { createMemoryTokenStore } from '../../../../core/infrastructure/http/tokenStore';
import { GENERATOR_VERSION } from '@pela/domain';
import { buildOfflineChallenge, buildOfflineDaily } from '../../../challenge/application/offlineChallenge';
import { CHALLENGE_FIXTURE, registerChallengeHandlers } from '../../../challenge/infrastructure/mock/challengeHandlers';
import { registerLessonHandlers } from '../../../lesson/infrastructure/mock/lessonHandlers';
import { registerSettingsHandlers } from '../../../settings/infrastructure/mock/settingsHandlers';
import type { SyncPushRecord } from '../../application/syncPushTypes';
import { writingDraftModel } from '../../../writing/infrastructure/mock/writingDraftModel';
import { createApiSyncPushSource } from '../ApiSyncPushSource';
import { SYNC_PUSH_SCENARIOS, registerSyncPushHandlers } from './syncPushHandlers';

const ME = 'de5e0000-0000-4000-8000-000000000001';
const NOW = Date.parse('2026-12-18T03:00:00Z');
const DAILY_A2_L1 = '1e550000-0000-4000-8000-000000000061';
const DAILY_A2_L2 = '1e550000-0000-4000-8000-000000000062';
const iso = (offsetMs: number) => new Date(NOW + offsetMs).toISOString();
const rid = (n: number) => `0b000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

async function setup(now = NOW) {
  const server = createFakeServer({ now: () => now });
  const model = learningModel(server);
  registerLessonHandlers(server, { learnerLevel: () => 'A2', model });
  registerSettingsHandlers(server);
  registerChallengeHandlers(server);
  registerSyncPushHandlers(server);
  const tokenStore = createMemoryTokenStore();
  const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: server.fetch });
  await tokenStore.set(server.sessions.issue(ME));

  const lesson = async (n: number, lessonId: string, sessionId: string, completedAt: string): Promise<SyncPushRecord> => {
    const content = (await client.GET('/lessons/{lessonId}', { params: { path: { lessonId } } })).data!;
    const answers = content.items.filter((i) => i.kind === 'question').map((i) => ({ questionId: i.question!.questionId!, answer: i.question!.correctAnswer!, attemptNo: 1, answeredAt: completedAt }));
    return { id: rid(n), kind: 'lesson_answers', createdAt: completedAt, payload: { lessonId, sessionId, startedAt: iso(-600_000), completedAt, answers } } as SyncPushRecord;
  };
  const report = (n: number, reportId: string): SyncPushRecord =>
    ({ id: rid(n), kind: 'app_report', createdAt: iso(0), payload: { reportId, category: 'bug', message: 'Ứng dụng bị treo khi mở bài', source: 'settings' } }) as unknown as SyncPushRecord;
  return { server, client, source: createApiSyncPushSource(client), lesson, report };
}

describe('server giả POST /sync/push', () => {
  it('lô rỗng: success, canonical theo sổ chung', async () => {
    const { source } = await setup();
    const res = await source.push('device-1', [], false);
    expect(res).toMatchObject({ status: 'success', recordsSynced: 0, results: [], canonical: { starTotal: BASE_STAR_TOTAL } });
  });

  it('Lesson accepted có outcome, gửi lại cùng sessionId là duplicate không cộng sao; canonical tăng một lần', async () => {
    const { source, lesson } = await setup();
    const rec = await lesson(1, DAILY_A2_L1, 'aaaaaaaa-0000-4000-8000-000000000001', iso(-60_000));
    const first = await source.push('device-1', [rec], false);
    expect(first.results[0]).toMatchObject({ id: rec.id, kind: 'lesson_answers', status: 'accepted', outcome: { correctCount: 8, totalCount: 8, starsEarned: 5, starsAdded: 5 }, error: null });
    expect(first.canonical.starTotal).toBe(BASE_STAR_TOTAL + 5);
    const again = await source.push('device-1', [{ ...rec, id: rid(2) }], false);
    expect(again.results[0]).toMatchObject({ status: 'duplicate', outcome: { starsAdded: 0 } });
    expect(again.canonical.starTotal).toBe(BASE_STAR_TOTAL + 5);
  });

  it('Lesson quá 3 ngày: OFFLINE_SESSION_EXPIRED không retryable; ở tương lai: dùng giờ server, vẫn nhận', async () => {
    const { source, lesson } = await setup();
    const old = await lesson(1, DAILY_A2_L1, 'aaaaaaaa-0000-4000-8000-000000000011', iso(-4 * 86_400_000));
    const future = await lesson(2, DAILY_A2_L1, 'aaaaaaaa-0000-4000-8000-000000000012', iso(3_600_000));
    const res = await source.push('device-1', [old, future], false);
    expect(res.results.map((r) => [r.status, r.error?.code ?? null, r.error?.retryable ?? null])).toEqual([
      ['rejected', 'OFFLINE_SESSION_EXPIRED', false],
      ['accepted', null, null],
    ]);
    expect(res).toMatchObject({ status: 'partial', recordsSynced: 1 });
  });

  it('lỗi của endpoint giữ nguyên mã, không retryable (bài khóa); bản ghi khác trong lô vẫn được ghi theo thứ tự', async () => {
    const { source, lesson, report } = await setup();
    const locked = await lesson(1, DAILY_A2_L2, 'aaaaaaaa-0000-4000-8000-000000000021', iso(-60_000));
    const res = await source.push('device-1', [locked, report(2, 'cccccccc-0000-4000-8000-000000000001')], false);
    expect(res.results.map((r) => [r.kind, r.status, r.error?.code ?? null])).toEqual([
      ['lesson_answers', 'rejected', 'LESSON_LOCKED'],
      ['app_report', 'accepted', null],
    ]);
    expect(res.results[0]!.error!.retryable).toBe(false);
  });

  it('báo lỗi gửi lại là duplicate', async () => {
    const { source, report } = await setup();
    await source.push('device-1', [report(1, 'cccccccc-0000-4000-8000-000000000002')], false);
    expect((await source.push('device-1', [report(2, 'cccccccc-0000-4000-8000-000000000002')], false)).results[0]!.status).toBe('duplicate');
  });

  it('kịch bản lỗi tạm thời: rejected retryable, status failed', async () => {
    const { source, report, server } = await setup();
    server.setScenario(SYNC_PUSH_SCENARIOS.retryable, true);
    const res = await source.push('device-1', [report(1, 'cccccccc-0000-4000-8000-000000000003')], false);
    expect(res).toMatchObject({ status: 'failed', recordsSynced: 0 });
    expect(res.results[0]!.error).toMatchObject({ retryable: true });
  });

  it('loại chưa hỗ trợ: UNKNOWN_RECORD_KIND', async () => {
    const { source } = await setup();
    const res = await source.push('device-1', [{ id: rid(1), kind: 'final_test_answers', createdAt: iso(0), payload: {} } as unknown as SyncPushRecord], false);
    expect(res.results[0]).toMatchObject({ status: 'rejected', error: { code: 'UNKNOWN_RECORD_KIND', retryable: false } });
  });

  it('cả lô 422: quá 50 bản ghi, trùng id, deviceId sai', async () => {
    const { source, report } = await setup();
    const many = Array.from({ length: 51 }, (_, i) => report(i + 1, `cccccccc-0000-4000-8000-${String(i).padStart(12, '0')}`));
    await expect(source.push('device-1', many, true)).rejects.toMatchObject({ status: 422, code: 'VALIDATION_FAILED' });
    const r = report(1, 'cccccccc-0000-4000-8000-000000000009');
    await expect(source.push('device-1', [r, r], false)).rejects.toMatchObject({ status: 422 });
    await expect(source.push('', [], false)).rejects.toMatchObject({ status: 422 });
  });

  it('nháp Writing: tạo, gửi lại cùng nội dung là duplicate, base cũ hơn bản server là conflict; xóa đúng nháp', async () => {
    const { source } = await setup();
    const draft = (n: number, text: string, baseUpdatedAt: string | null) =>
      ({ id: rid(n), kind: 'writing_draft', createdAt: iso(0), payload: { draftId: rid(50), promptSource: 'freeform', title: '', text, baseUpdatedAt } }) as SyncPushRecord;
    const created = (await source.push('device-1', [draft(1, 'one', null)], false)).results[0]!;
    expect(created).toMatchObject({ status: 'accepted', outcome: { updatedAt: iso(0) } });
    expect((await source.push('device-1', [draft(2, 'one', null)], false)).results[0]!.status).toBe('duplicate');
    const base = created.outcome!.updatedAt!;
    const next = (await source.push('device-1', [draft(3, 'two', base)], false)).results[0]!;
    expect(next.status).toBe('accepted');
    expect((await source.push('device-1', [draft(4, 'three', base)], false)).results[0]!.status).toBe('conflict');
    const del = (n: number) => ({ id: rid(n), kind: 'writing_draft_delete', createdAt: iso(0), payload: { draftId: rid(50) } }) as SyncPushRecord;
    expect((await source.push('device-1', [del(5)], false)).results[0]!.status).toBe('accepted');
    expect((await source.push('device-1', [del(6)], false)).results[0]!.status).toBe('duplicate');
  });

  it('xóa nháp kèm baseUpdatedAt (API-90, như backend #69): server mới hơn → conflict, vẫn xóa, giữ bản server ở sync_conflict; gửi lại → duplicate; base bằng, mới hơn hoặc không gửi → accepted', async () => {
    const { server, source } = await setup();
    const drafts = writingDraftModel(server);
    const save = async (n: number, draftId: string) =>
      (await source.push('device-1', [{ id: rid(n), kind: 'writing_draft', createdAt: iso(0), payload: { draftId, promptSource: 'freeform', title: '', text: `text ${n}`, baseUpdatedAt: null } } as SyncPushRecord], false)).results[0]!.outcome!.updatedAt!;
    const del = (n: number, draftId: string, baseUpdatedAt?: string | null) =>
      ({ id: rid(n), kind: 'writing_draft_delete', createdAt: iso(0), payload: baseUpdatedAt === undefined ? { draftId } : { draftId, baseUpdatedAt } }) as SyncPushRecord;
    const push = async (r: SyncPushRecord) => (await source.push('device-1', [r], false)).results[0]!;

    // Server mới hơn bản máy đã thấy (sửa ở máy khác)
    const seen = await save(1, rid(60));
    drafts.editElsewhere(ME, rid(60), 'edited on tablet');
    const conflict = del(2, rid(60), seen);
    expect(await push(conflict)).toMatchObject({ status: 'conflict', error: null });
    expect(drafts.has(ME, rid(60))).toBe(false);
    expect(drafts.conflicts()).toEqual([{ userId: ME, draftId: rid(60), text: 'edited on tablet', title: null }]);
    // Gửi lại cùng bản ghi (mất phản hồi) hoặc bản ghi mới: nháp không còn → duplicate, không ghi thêm conflict
    expect((await push(conflict)).status).toBe('duplicate');
    expect((await push(del(3, rid(60), seen))).status).toBe('duplicate');
    expect(drafts.conflicts()).toHaveLength(1);

    // Bằng bản server → accepted
    const same = await save(4, rid(61));
    expect((await push(del(5, rid(61), same))).status).toBe('accepted');
    // Bản server cũ hơn base → accepted
    await save(6, rid(62));
    expect((await push(del(7, rid(62), iso(60_000)))).status).toBe('accepted');
    // Không gửi base hoặc null → xóa không so, kể cả khi server vừa sửa
    await save(8, rid(63));
    drafts.editElsewhere(ME, rid(63), 'edited on tablet');
    expect((await push(del(9, rid(63)))).status).toBe('accepted');
    await save(10, rid(64));
    drafts.editElsewhere(ME, rid(64), 'edited on tablet');
    expect((await push(del(11, rid(64), null))).status).toBe('accepted');
    expect(drafts.conflicts()).toHaveLength(1);
    expect(drafts.list(ME)).toEqual([]);
  });

  describe('Challenge sinh offline (UC-21 A1)', () => {
    const words = CHALLENGE_FIXTURE.vocabulary;
    const offlineDaily = (date = '2026-12-18') => {
      const built = buildOfflineDaily(ME, date, {
        level: 'A2',
        config: { dailySizeByMinutes: { '5': 10 }, generatorVersion: GENERATOR_VERSION },
        cards: [],
        vocabulary: words.map((w) => ({ vocabId: w.vocabId, word: w.word, meaning: w.meaning, ipa: null, partOfSpeech: null, exampleSentence: w.exampleSentence, exampleMeaning: null, audioUrl: null })),
        lessonWords: words.map((w, i) => ({ vocabId: w.vocabId, topicName: w.topic ?? '', topicLevel: w.cefrLevel ?? '', topicOrder: i })),
      });
      if (built.kind !== 'built') throw new Error(built.reason);
      return built.session;
    };
    const record = (n: number, sessionId: string, offline: unknown, answers: { itemId: string; answer: string; answeredAt: string }[] = []): SyncPushRecord =>
      ({ id: rid(n), kind: 'challenge_answers', createdAt: iso(0), payload: { sessionId, answers, completedAt: iso(0), offlineSession: offline } }) as unknown as SyncPushRecord;

    it('dựng lại phiên rồi chấm từ đáp án thô; gửi lại là duplicate', async () => {
      const { source } = await setup();
      const session = offlineDaily();
      const answers = session.items.map((i) => ({ itemId: i.itemId, answer: i.correctAnswer!, answeredAt: iso(0) }));
      const first = await source.push('device-1', [record(1, session.sessionId, session.offline, answers)], false);
      expect(first.results[0]).toMatchObject({ status: 'accepted', outcome: { correctCount: 10, totalCount: 10, starsEarned: 5 } });
      const again = await source.push('device-1', [record(2, session.sessionId, session.offline, answers)], false);
      expect(again.results[0]!.status).toBe('duplicate');
    });

    it('Weekly sinh offline vào Chủ nhật: server dựng lại và chấm', async () => {
      const sunday = Date.parse('2026-12-20T03:00:00Z');
      const { source } = await setup(sunday);
      const a2 = words.filter((w) => w.cefrLevel === 'A2').slice(0, 14);
      const built = buildOfflineChallenge(ME, '2026-12-20', 'weekly', {
        level: 'A2',
        config: { dailySizeByMinutes: { '5': 10 }, generatorVersion: GENERATOR_VERSION, weeklySizeByMinutes: { '5': 25 }, weeklyMinWords: 10 },
        cards: [],
        vocabulary: words.map((w) => ({ vocabId: w.vocabId, word: w.word, meaning: w.meaning, ipa: null, partOfSpeech: null, exampleSentence: w.exampleSentence, exampleMeaning: null, audioUrl: null })),
        lessonWords: [],
        learnedVocabIds: a2.map((w) => w.vocabId),
      });
      if (built.kind !== 'built') throw new Error(built.reason);
      expect(built.session.type).toBe('weekly');
      const at = new Date(sunday).toISOString();
      const answers = built.session.items.map((i) => ({ itemId: i.itemId, answer: i.correctAnswer!, answeredAt: at }));
      const rec = { id: rid(1), kind: 'challenge_answers', createdAt: at, payload: { sessionId: built.session.sessionId, answers, completedAt: at, offlineSession: built.session.offline } } as unknown as SyncPushRecord;
      const res = await source.push('device-1', [rec], false);
      expect(res.results[0]).toMatchObject({ status: 'accepted', outcome: { correctCount: built.session.totalCount, totalCount: built.session.totalCount } });
    });

    it('sai sessionId, sai ngày, câu không khớp từ vựng: OFFLINE_SESSION_INVALID', async () => {
      const { source } = await setup();
      const session = offlineDaily();
      const other = offlineDaily('2026-12-17');
      const tampered = { ...session.offline!, items: session.offline!.items.map((i, k) => (k === 0 ? { ...i, options: ['x', 'y', 'z', 'w'], type: 'mcq' as const, direction: 'word_to_meaning' as const } : i)) };
      const res = await source.push(
        'device-1',
        [
          record(1, other.sessionId, session.offline),
          record(2, other.sessionId, other.offline),
          record(3, session.sessionId, tampered),
          record(4, session.sessionId, { ...session.offline!, type: 'weekly' }),
        ],
        false,
      );
      expect(res.results.map((r) => [r.status, r.error?.code, (r.error?.details as { field?: string } | null)?.field])).toEqual([
        ['rejected', 'OFFLINE_SESSION_INVALID', 'sessionId'],
        ['rejected', 'OFFLINE_SESSION_INVALID', 'challengeDate'],
        ['rejected', 'OFFLINE_SESSION_INVALID', 'items'],
        ['rejected', 'OFFLINE_SESSION_INVALID', 'type'],
      ]);
    });
  });
});
