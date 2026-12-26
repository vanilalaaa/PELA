import { describe, expect, it } from 'vitest';
import { EMPTY_SCENARIO, createFakeServer } from '../../../../core/infrastructure/fakeServer';
import { createApiClient } from '../../../../core/infrastructure/http/createApiClient';
import { createMemoryTokenStore } from '../../../../core/infrastructure/http/tokenStore';
import { createMemoryKeyValueStore } from '../../../../core/infrastructure/storage/keyValueStore';
import type { CefrLevel } from '../../../../domain/types';
import { createWritingUseCases } from '../../application';
import { createApiSyncPushSource } from '../../../sync/infrastructure/ApiSyncPushSource';
import { registerSyncPushHandlers } from '../../../sync/infrastructure/mock/syncPushHandlers';
import type { SyncPushRecord } from '../../../sync/application/syncPushTypes';
import { createApiWritingRepository } from '../ApiWritingRepository';
import { LONG_HISTORY_COUNT, WRITING_FIXTURE, WRITING_SCENARIOS, registerWritingHandlers, topicPreferenceRank } from './writingHandlers';

const ME = 'de5e0000-0000-4000-8000-000000000001';
const OTHER = 'de5e0000-0000-4000-8000-000000000002';
const TRAVEL_1 = '9a000000-0000-4000-8000-000000000101';
/** 2026-12-10 08:00 giờ Việt Nam. */
const START = Date.parse('2026-12-10T01:00:00Z');

/** Bài đủ 50–100 từ cho đề Travel A2, có lỗi "go" và cụm "very fun". */
const ESSAY =
  'Last summer I go to Da Nang with my family. We travelled by train and the trip was very fun. ' +
  'The beach was clean and the food was delicious. My favourite thing was swimming in the sea every morning. ' +
  'In the evening we walked along the river and watched the dragon bridge. I want to visit Da Nang again next year with my friends.';

async function setup(level: CefrLevel | null = 'A2', userId = ME, store = createMemoryKeyValueStore(), interests: string[] = []) {
  let now = START;
  const server = createFakeServer({ store, now: () => now });
  registerWritingHandlers(server, { learnerLevel: () => level, learnerInterests: () => interests });
  const tokenStore = createMemoryTokenStore();
  const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: server.fetch });
  await tokenStore.set(server.sessions.issue(userId));
  const repo = createApiWritingRepository(client);
  return {
    server,
    repo,
    advance: (ms: number) => {
      now += ms;
    },
    switchUser: async (id: string) => tokenStore.set(server.sessions.issue(id)),
  };
}

const bankSubmit = (submissionId: string, text = ESSAY) => ({ submissionId, promptSource: 'bank' as const, promptQuestionId: TRAVEL_1, text });

describe('server giả: chủ đề Writing (GET /practice/writing/topics, API-55)', () => {
  it('chủ đề của kho đề ở cấp hiện tại kèm số đề; chưa làm thì doneCount 0; không ai hợp sở thích thì theo tên', async () => {
    const { repo } = await setup('A2');
    const count = WRITING_FIXTURE.prompts.filter((p) => p.cefrLevel === 'A2' && p.topic === 'Travel').length;
    expect(await repo.listTopics()).toEqual([{ name: 'Travel', promptCount: count, doneCount: 0, preferred: false }]);
  });

  it('doneCount chỉ tính đề có bài đã chấm', async () => {
    const { repo, advance } = await setup('A2');
    await repo.submit(bankSubmit('5d000000-0000-4000-8000-0000000000b1'));
    expect((await repo.listTopics())[0]?.doneCount).toBe(0);
    advance(WRITING_FIXTURE.settings.gradeDelayMs);
    expect((await repo.listTopics())[0]?.doneCount).toBe(1);
  });

  it('khớp sở thích như backend: từ bắt đầu bằng khóa sở thích', async () => {
    const { repo } = await setup('A2', ME, createMemoryKeyValueStore(), ['travel']);
    expect((await repo.listTopics())[0]).toMatchObject({ name: 'Travel', preferred: true });
    expect(topicPreferenceRank('Technology', ['sport', 'tech'])).toBe(1);
    expect(topicPreferenceRank('Daily Life', ['tech'])).toBe(Number.POSITIVE_INFINITY);
    expect(topicPreferenceRank('Sports', ['', 'sport'])).toBe(1);
  });

  it('chưa có cấp → 422 LEVEL_REQUIRED', async () => {
    const { repo } = await setup(null);
    await expect(repo.listTopics()).rejects.toMatchObject({ status: 422, code: 'LEVEL_REQUIRED' });
  });
});

describe('server giả: Writing (ApiWritingRepository)', () => {
  it('mở lại app (server mới, cùng store): bài nộp, kết quả chấm và lượt đã dùng vẫn còn', async () => {
    const store = createMemoryKeyValueStore();
    const first = await setup('A2', ME, store);
    const id = '5d000000-0000-4000-8000-0000000000a1';
    await first.repo.submit(bankSubmit(id));

    const again = await setup('A2', ME, store);
    again.advance(WRITING_FIXTURE.settings.gradeDelayMs);
    expect(await again.repo.getSubmission(id)).toMatchObject({ submissionId: id, status: 'graded' });
    expect((await again.repo.getQuota()).gradingsLeft).toBe(4);
    expect((await again.repo.getHistory()).items.map((x) => x.submissionId)).toContain(id);
  });

  it('đề có sẵn: đề seed 9a… theo topic + trình độ, đề chưa làm trước; lượt chấm còn lại ở GET /practice/writing/quota (API-54)', async () => {
    const { repo } = await setup();
    const list = await repo.listPrompts('travel');
    expect(list.items.map((p) => p.questionId)).toEqual(WRITING_FIXTURE.prompts.filter((p) => p.topic === 'Travel').map((p) => p.questionId));
    expect(list.items[0]).toEqual({ questionId: TRAVEL_1, text: expect.stringContaining('holiday'), taskType: 'email', minWords: 50, maxWords: 100, done: false });
    expect(await repo.getQuota()).toEqual({ gradingsLeft: 5, dailyLimit: 5 });
    expect(await repo.listPrompts('Work')).toEqual({ items: [] });
    expect((await repo.listPrompts('Travel', 2)).items).toHaveLength(2);
  });

  it('danh sách đề không chờ quota: quota treo hoặc lỗi vẫn trả đề; readQuota lỗi → null; khuôn quota đúng openapi', async () => {
    const { server } = await setup();
    const tokenStore = createMemoryTokenStore();
    let quotaCalls = 0;
    let quotaMode: 'hang' | 'fail' = 'hang';
    const flaky: typeof server.fetch = (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (!url.includes('/practice/writing/quota')) return server.fetch(input, init);
      quotaCalls += 1;
      return quotaMode === 'hang' ? new Promise<Response>(() => undefined) : Promise.resolve(new Response('{}', { status: 503 }));
    };
    const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: flaky });
    await tokenStore.set(server.sessions.issue(ME));
    const repo = createApiWritingRepository(client);
    void repo.getQuota();
    expect((await repo.listPrompts('Travel')).items.length).toBeGreaterThan(0);
    expect(quotaCalls).toBe(1);
    quotaMode = 'fail';
    await expect(createWritingUseCases(repo).readQuota()).resolves.toBeNull();

    const ok = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: server.fetch }).client;
    const { data } = await ok.GET('/practice/writing/quota');
    expect(data).toEqual({ dailyGradingLimit: 5, gradingsLeftToday: 5, resetsAt: '2026-12-10T17:00:00.000Z' });
    await expect(createWritingUseCases(createApiWritingRepository(ok)).readQuota()).resolves.toEqual({ gradingsLeft: 5, dailyLimit: 5 });
  });

  it('đề đã làm xuống cuối danh sách, lượt còn lại giảm; chưa có trình độ → 422 LEVEL_REQUIRED', async () => {
    const { repo } = await setup();
    await repo.submit(bankSubmit('5d000000-0000-4000-8000-000000000001'));
    const list = await repo.listPrompts('Travel');
    expect(list.items.at(-1)).toMatchObject({ questionId: TRAVEL_1, done: true });
    expect((await repo.getQuota()).gradingsLeft).toBe(4);
    await expect((await setup(null)).repo.listPrompts('Travel')).rejects.toMatchObject({ status: 422, code: 'LEVEL_REQUIRED' });
  });

  it('nộp → pending, sau thời gian chấm → graded với điểm, sao theo star.writing_bands, lỗi tính vị trí trên bài', async () => {
    const { repo, advance } = await setup();
    const id = '5d000000-0000-4000-8000-000000000002';
    expect(await repo.submit(bankSubmit(id))).toEqual({ submissionId: id, status: 'pending' });
    expect(await repo.getSubmission(id)).toMatchObject({ status: 'pending', score: null, issues: [] });

    advance(WRITING_FIXTURE.settings.gradeDelayMs);
    const graded = await repo.getSubmission(id);
    expect(graded).toMatchObject({ status: 'graded', score: 72, starsEarned: 3, wordCount: 64, promptSource: 'bank', submittedText: ESSAY });
    const go = graded.issues.find((i) => i.original === 'go')!;
    expect(ESSAY.slice(go.startOffset, go.endOffset)).toBe('go');
    expect(go).toMatchObject({ sentenceIndex: 0, suggestion: 'went', category: 'grammar' });
    expect(graded.issues.find((i) => i.original === 'very fun')).toMatchObject({ sentenceIndex: 1 });
    expect(graded.rewrites).toEqual([
      'Last summer I went to Da Nang with my family.',
      'We travelled by train and the trip was a lot of fun.',
    ]);
    expect(graded.vocabSuggestions).toEqual([expect.objectContaining({ learnerForm: 'very fun', word: 'enjoyable', status: 'suggested' })]);
  });

  it('gửi lại cùng submissionId trả trạng thái hiện tại; người khác dùng id đó → 409', async () => {
    const { repo, advance, switchUser } = await setup();
    const id = '5d000000-0000-4000-8000-000000000003';
    await repo.submit(bankSubmit(id));
    advance(WRITING_FIXTURE.settings.gradeDelayMs);
    expect(await repo.submit(bankSubmit(id, `${ESSAY} Again.`))).toEqual({ submissionId: id, status: 'graded' });
    expect((await repo.getHistory()).total).toBe(1);
    await switchUser(OTHER);
    await expect(repo.submit(bankSubmit(id))).rejects.toMatchObject({ status: 409, code: 'SUBMISSION_ID_CONFLICT' });
    await expect(repo.getSubmission(id)).rejects.toMatchObject({ status: 404, code: 'SUBMISSION_NOT_FOUND' });
  });

  it('số từ ngoài khoảng của đề → 422 WORD_COUNT_OUT_OF_RANGE kèm wordCount/minWords/maxWords; tự do 20–300', async () => {
    const { repo } = await setup();
    await expect(repo.submit(bankSubmit('5d000000-0000-4000-8000-000000000004', 'Too short.'))).rejects.toMatchObject({
      status: 422,
      code: 'WORD_COUNT_OUT_OF_RANGE',
      details: { wordCount: 2, minWords: 50, maxWords: 100 },
    });
    const freeform = { submissionId: '5d000000-0000-4000-8000-000000000005', promptSource: 'freeform' as const, text: 'word '.repeat(19) };
    await expect(repo.submit(freeform)).rejects.toMatchObject({ details: { wordCount: 19, minWords: 20, maxWords: 300 } });
    await expect(repo.submit({ ...freeform, text: 'word '.repeat(20) })).resolves.toMatchObject({ status: 'pending' });
  });

  it('đề không có hoặc thiếu id đề → 404 PROMPT_NOT_FOUND / 422 VALIDATION_FAILED', async () => {
    const { repo } = await setup();
    await expect(repo.submit({ ...bankSubmit('5d000000-0000-4000-8000-000000000006'), promptQuestionId: '9a000000-0000-4000-8000-000000000999' })).rejects.toMatchObject({ status: 404, code: 'PROMPT_NOT_FOUND' });
    await expect(repo.submit({ ...bankSubmit('5d000000-0000-4000-8000-000000000006'), promptQuestionId: null })).rejects.toMatchObject({ status: 422, code: 'VALIDATION_FAILED' });
    await expect(repo.submit({ submissionId: '5d000000-0000-4000-8000-000000000007', promptSource: 'ai_generated', ragCacheId: '7c000000-0000-4000-8000-000000000999', text: ESSAY })).rejects.toMatchObject({ status: 404, code: 'PROMPT_NOT_FOUND' });
  });

  it('hết lượt chấm (writing.daily_limit = 5) → 429 WRITING_QUOTA_EXCEEDED, giữ nháp; ngày sau nộp lại cùng id được', async () => {
    const { repo, advance, switchUser } = await setup();
    for (let i = 1; i <= 5; i++) await repo.submit(bankSubmit(`5d000000-0000-4000-8000-00000000010${i}`));
    const sixth = '5d000000-0000-4000-8000-000000000106';
    await expect(repo.submit(bankSubmit(sixth))).rejects.toMatchObject({
      status: 429,
      code: 'WRITING_QUOTA_EXCEEDED',
      details: { submissionId: sixth, status: 'draft', dailyLimit: 5, resetsAt: '2026-12-10T17:00:00.000Z' },
    });
    expect(await repo.getSubmission(sixth)).toMatchObject({ status: 'draft', submittedAt: null });
    advance(24 * 3_600_000);
    await switchUser(ME); // access token giả hết hạn sau 1 giờ
    await expect(repo.submit(bankSubmit(sixth))).resolves.toEqual({ submissionId: sixth, status: 'pending' });
  });

  it('kịch bản dev: hết lượt ngay; AI chấm lỗi → retry_queued kèm nextRetryAt', async () => {
    const { repo, server, advance } = await setup();
    server.setScenario(WRITING_SCENARIOS.quotaExceeded, true);
    // Số lượt trên đề cũng phải là 0, khớp với 429 khi nộp.
    expect(await repo.getQuota()).toMatchObject({ gradingsLeft: 0 });
    await expect(repo.submit(bankSubmit('5d000000-0000-4000-8000-000000000201'))).rejects.toMatchObject({ status: 429 });
    server.setScenario(WRITING_SCENARIOS.quotaExceeded, false);
    server.setScenario(WRITING_SCENARIOS.retryQueued, true);
    await repo.submit(bankSubmit('5d000000-0000-4000-8000-000000000202'));
    advance(WRITING_FIXTURE.settings.gradeDelayMs);
    expect(await repo.getSubmission('5d000000-0000-4000-8000-000000000202')).toMatchObject({ status: 'retry_queued', nextRetryAt: expect.any(String) });
  });

  it('retry_queued tới nextRetryAt thì chấm lại (A.14); kịch bản gradeFailed → failed và hoàn lượt', async () => {
    const { repo, server, advance } = await setup();
    const queued = '5d000000-0000-4000-8000-000000000211';
    server.setScenario(WRITING_SCENARIOS.retryQueued, true);
    await repo.submit(bankSubmit(queued));
    advance(WRITING_FIXTURE.settings.gradeDelayMs);
    expect(await repo.getSubmission(queued)).toMatchObject({ status: 'retry_queued' });
    // Chờ chấm lại vẫn tạm tính lượt để không nộp vượt (openapi submitWriting).
    expect((await repo.getQuota()).gradingsLeft).toBe(4);
    server.setScenario(WRITING_SCENARIOS.retryQueued, false);
    advance(WRITING_FIXTURE.settings.retryDelayMinutes * 60_000);
    expect(await repo.getSubmission(queued)).toMatchObject({ status: 'graded', nextRetryAt: null });

    const failed = '5d000000-0000-4000-8000-000000000212';
    server.setScenario(WRITING_SCENARIOS.gradeFailed, true);
    await repo.submit(bankSubmit(failed));
    advance(WRITING_FIXTURE.settings.gradeDelayMs);
    expect(await repo.getSubmission(failed)).toMatchObject({ status: 'failed', score: null, nextRetryAt: null });
    expect((await repo.getQuota()).gradingsLeft).toBe(4);
  });

  it('AI tạo đề → ai_generated kèm ragCacheId nộp được; lỗi AI → đề có sẵn chưa làm kèm fallbackReason', async () => {
    const { repo, server } = await setup();
    const ai = await repo.generatePrompt({ topic: 'Travel' });
    expect(ai).toMatchObject({ promptSource: 'ai_generated', ragCacheId: expect.any(String), questionId: null, cacheHit: false, fallbackReason: null });
    await expect(repo.submit({ submissionId: '5d000000-0000-4000-8000-000000000301', promptSource: 'ai_generated', ragCacheId: ai.ragCacheId, text: ESSAY })).resolves.toMatchObject({ status: 'pending' });

    await repo.submit(bankSubmit('5d000000-0000-4000-8000-000000000302'));
    server.setScenario(WRITING_SCENARIOS.aiFallback, true);
    expect(await repo.generatePrompt({ topic: 'Travel' })).toMatchObject({
      promptSource: 'bank',
      questionId: '9a000000-0000-4000-8000-000000000102',
      fallbackReason: 'TIMEOUT',
    });
    await expect(repo.generatePrompt({ topic: 'Space' })).rejects.toMatchObject({ status: 404, code: 'NO_PROMPT_AVAILABLE' });
  });

  it('lịch sử (GET /practice/writing/history): mới nhất trước, phân trang, xu hướng điểm cũ → mới, loại lỗi', async () => {
    const { repo, advance, server } = await setup();
    await repo.submit(bankSubmit('5d000000-0000-4000-8000-000000000401'));
    advance(60_000);
    await repo.submit(bankSubmit('5d000000-0000-4000-8000-000000000402'));
    advance(WRITING_FIXTURE.settings.gradeDelayMs);
    const first = await repo.getHistory({ page: 1, limit: 1 });
    expect(first).toMatchObject({ page: 1, limit: 1, total: 2 });
    expect(first.items.map((i) => i.submissionId)).toEqual(['5d000000-0000-4000-8000-000000000402']);
    // openapi: xu hướng là `limit` bài chấm gần nhất, cũ → mới.
    expect(first.scoreTrend.map((p) => p.submissionId)).toEqual(['5d000000-0000-4000-8000-000000000402']);
    expect((await repo.getHistory({ page: 2, limit: 2 })).scoreTrend.map((p) => p.submissionId)).toEqual([
      '5d000000-0000-4000-8000-000000000401',
      '5d000000-0000-4000-8000-000000000402',
    ]);
    // Chỉ lỗi mức error (openapi).
    expect(first.topIssueCategories).toEqual([{ category: 'grammar', count: 2 }]);
    server.setScenario(EMPTY_SCENARIO, true);
    expect(await repo.getHistory()).toMatchObject({ items: [], total: 0 });
  });

  it('kịch bản longHistory: thêm bài đã chấm ở các ngày trước để thấy tải trang; mở được kết quả; không tốn lượt hôm nay', async () => {
    const { repo, server } = await setup();
    server.setScenario(WRITING_SCENARIOS.longHistory, true);
    const first = await repo.getHistory({ page: 1, limit: 20 });
    expect(first).toMatchObject({ page: 1, total: LONG_HISTORY_COUNT });
    expect(first.items).toHaveLength(20);
    const second = await repo.getHistory({ page: 2, limit: 20 });
    expect(second.items).toHaveLength(LONG_HISTORY_COUNT - 20);
    expect(new Set([...first.items, ...second.items].map((x) => x.submissionId)).size).toBe(LONG_HISTORY_COUNT);
    expect(await repo.getSubmission(first.items[0]!.submissionId)).toMatchObject({ status: 'graded' });
    expect((await repo.getQuota()).gradingsLeft).toBe(WRITING_FIXTURE.settings.dailyLimit);
    server.setScenario(WRITING_SCENARIOS.longHistory, false);
    expect((await repo.getHistory()).total).toBe(0);
  });

  it('thêm từ gợi ý vào ôn tập: added kèm vocabId; gọi lại trả trạng thái hiện tại; id lạ → 404', async () => {
    const { repo, advance } = await setup();
    await repo.submit(bankSubmit('5d000000-0000-4000-8000-000000000501'));
    advance(WRITING_FIXTURE.settings.gradeDelayMs);
    const { suggestionId } = (await repo.getSubmission('5d000000-0000-4000-8000-000000000501')).vocabSuggestions[0]!;
    const added = await repo.addVocabSuggestion(suggestionId);
    expect(added).toMatchObject({ suggestionId, status: 'added', vocabId: expect.any(String) });
    expect(await repo.addVocabSuggestion(suggestionId)).toEqual(added);
    expect((await repo.getSubmission('5d000000-0000-4000-8000-000000000501')).vocabSuggestions[0]).toMatchObject({ status: 'added' });
    await expect(repo.addVocabSuggestion('b2000000-0000-4000-8000-000000000999')).rejects.toMatchObject({ status: 404, code: 'SUGGESTION_NOT_FOUND' });
  });

  it('bỏ qua từ gợi ý: suggested → dismissed, gọi lại vẫn dismissed; đã thêm thì 409; thêm sau khi bỏ qua → 409', async () => {
    const { repo, advance } = await setup();
    const id = '5d000000-0000-4000-8000-000000000301';
    await repo.submit(bankSubmit(id, `${ESSAY} The view was beautifull.`));
    advance(WRITING_FIXTURE.settings.gradeDelayMs);
    const [first, second] = (await repo.getSubmission(id)).vocabSuggestions;
    expect(second).toBeDefined();
    expect(await repo.dismissVocabSuggestion(first!.suggestionId)).toEqual({ suggestionId: first!.suggestionId, status: 'dismissed' });
    expect(await repo.dismissVocabSuggestion(first!.suggestionId)).toEqual({ suggestionId: first!.suggestionId, status: 'dismissed' });
    await expect(repo.addVocabSuggestion(first!.suggestionId)).rejects.toMatchObject({ status: 409, code: 'SUGGESTION_DISMISSED' });
    await repo.addVocabSuggestion(second!.suggestionId);
    await expect(repo.dismissVocabSuggestion(second!.suggestionId)).rejects.toMatchObject({ status: 409, code: 'SUGGESTION_ALREADY_ADDED' });
    expect((await repo.getSubmission(id)).vocabSuggestions.map((v) => v.status)).toEqual(['dismissed', 'added']);
    await expect(repo.dismissVocabSuggestion('b2000000-0000-4000-8000-000000000999')).rejects.toMatchObject({ status: 404 });
  });

  it('kịch bản dev: vocabFailed → 503 không đổi trạng thái; vocabConflict → máy khác đã đổi trước, trả 409', async () => {
    const { repo, advance, server } = await setup();
    const id = '5d000000-0000-4000-8000-000000000311';
    await repo.submit(bankSubmit(id, `${ESSAY} The view was beautifull.`));
    advance(WRITING_FIXTURE.settings.gradeDelayMs);
    const [first, second] = (await repo.getSubmission(id)).vocabSuggestions;

    server.setScenario(WRITING_SCENARIOS.vocabFailed, true);
    await expect(repo.addVocabSuggestion(first!.suggestionId)).rejects.toMatchObject({ status: 503 });
    await expect(repo.dismissVocabSuggestion(first!.suggestionId)).rejects.toMatchObject({ status: 503 });
    expect((await repo.getSubmission(id)).vocabSuggestions.map((v) => v.status)).toEqual(['suggested', 'suggested']);
    server.setScenario(WRITING_SCENARIOS.vocabFailed, false);

    server.setScenario(WRITING_SCENARIOS.vocabConflict, true);
    await expect(repo.addVocabSuggestion(first!.suggestionId)).rejects.toMatchObject({ status: 409, code: 'SUGGESTION_DISMISSED' });
    await expect(repo.dismissVocabSuggestion(second!.suggestionId)).rejects.toMatchObject({ status: 409, code: 'SUGGESTION_ALREADY_ADDED' });
    expect((await repo.getSubmission(id)).vocabSuggestions.map((v) => v.status)).toEqual(['dismissed', 'added']);
  });

  it('tiêu đề bài tự do (API-56): lưu, trả trong kết quả và lịch sử kèm excerpt; 100 ký tự nhận, 101 ký tự → 422 (openapi maxLength 100); đề có sẵn bỏ qua', async () => {
    const { repo, advance } = await setup();
    const text = 'word '.repeat(25).trim();
    await repo.submit({ submissionId: '5d000000-0000-4000-8000-0000000000f1', promptSource: 'freeform', text, title: 'My weekend' });
    await repo.submit({ submissionId: '5d000000-0000-4000-8000-0000000000f2', promptSource: 'freeform', text });
    await repo.submit({ ...bankSubmit('5d000000-0000-4000-8000-0000000000f3'), title: 'ignored' });
    await expect(
      repo.submit({ submissionId: '5d000000-0000-4000-8000-0000000000f4', promptSource: 'freeform', text, title: 'x'.repeat(101) }),
    ).rejects.toMatchObject({ status: 422, code: 'VALIDATION_FAILED' });
    await repo.submit({ submissionId: '5d000000-0000-4000-8000-0000000000f5', promptSource: 'freeform', text, title: 'y'.repeat(100) });
    advance(WRITING_FIXTURE.settings.gradeDelayMs);
    expect(await repo.getSubmission('5d000000-0000-4000-8000-0000000000f1')).toMatchObject({ title: 'My weekend' });
    const items = (await repo.getHistory()).items;
    const byId = (id: string) => items.find((x) => x.submissionId === id)!;
    expect(byId('5d000000-0000-4000-8000-0000000000f1')).toMatchObject({ title: 'My weekend', excerpt: expect.stringMatching(/^word word/) });
    expect(byId('5d000000-0000-4000-8000-0000000000f2')).toMatchObject({ title: null });
    expect(byId('5d000000-0000-4000-8000-0000000000f3')).toMatchObject({ title: null, excerpt: null });
  });
});

describe('kịch bản writing.noPrompt', () => {
  it('AI lỗi và kho không có đề cho chủ đề + trình độ: 404 NO_PROMPT_AVAILABLE như WritingPromptService', async () => {
    const { repo, server } = await setup();
    server.setScenario(WRITING_SCENARIOS.noPrompt, true);
    await expect(repo.generatePrompt({ topic: 'Travel' })).rejects.toMatchObject({ status: 404, code: 'NO_PROMPT_AVAILABLE' });
    server.setScenario(WRITING_SCENARIOS.noPrompt, false);
    await expect(repo.generatePrompt({ topic: 'Travel' })).resolves.toMatchObject({ promptSource: 'ai_generated' });
  });
});

describe('server giả: bỏ nháp qua đồng bộ (writing_draft_delete, GAP-141)', () => {
  it('như WritingDraftService.delete: id đã là bài nộp (đang chấm, đã chấm) → DRAFT_ALREADY_SUBMITTED kèm status; id lạ → duplicate', async () => {
    let now = START;
    const server = createFakeServer({ now: () => now });
    registerWritingHandlers(server, { learnerLevel: () => 'A2', learnerInterests: () => [] });
    registerSyncPushHandlers(server);
    const tokenStore = createMemoryTokenStore();
    const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: server.fetch });
    await tokenStore.set(server.sessions.issue(ME));
    const repo = createApiWritingRepository(client);
    const push = createApiSyncPushSource(client);
    const del = (n: number, draftId: string) =>
      ({ id: `7e000000-0000-4000-8000-00000000000${n}`, kind: 'writing_draft_delete', createdAt: new Date(now).toISOString(), payload: { draftId } }) as SyncPushRecord;

    const id = '5d000000-0000-4000-8000-0000000000d1';
    await repo.submit(bankSubmit(id));
    expect((await push.push('device-1', [del(1, id)], false)).results[0]).toMatchObject({
      status: 'rejected',
      error: { code: 'DRAFT_ALREADY_SUBMITTED', details: { status: 'pending' }, retryable: false },
    });
    now += WRITING_FIXTURE.settings.gradeDelayMs;
    expect((await push.push('device-1', [del(2, id)], false)).results[0]).toMatchObject({ error: { code: 'DRAFT_ALREADY_SUBMITTED', details: { status: 'graded' } } });

    expect((await push.push('device-1', [del(3, '5d000000-0000-4000-8000-0000000000d9')], false)).results[0]).toMatchObject({ status: 'duplicate', error: null });

    // Bài giữ lại vì hết lượt (status draft) vẫn là nháp ở backend: xóa, accepted; gửi lại thì duplicate.
    const held = '5d000000-0000-4000-8000-0000000000d2';
    server.setScenario(WRITING_SCENARIOS.quotaExceeded, true);
    await expect(repo.submit(bankSubmit(held))).rejects.toMatchObject({ status: 429 });
    server.setScenario(WRITING_SCENARIOS.quotaExceeded, false);
    expect((await push.push('device-1', [del(4, held)], false)).results[0]).toMatchObject({ status: 'accepted', error: null });
    await expect(repo.getSubmission(held)).rejects.toMatchObject({ status: 404 });
    expect((await push.push('device-1', [del(5, held)], false)).results[0]).toMatchObject({ status: 'duplicate', error: null });
  });
});

describe('server giả: nháp bị xóa ở máy khác đúng lúc nộp (409 DRAFT_DELETED, API-91)', () => {
  it('như WritingSubmissionService.submit: kịch bản bật và id là nháp trên server → 409 DRAFT_DELETED, nháp mất, bài chưa nộp; nộp lại cùng id → nhận như bài mới', async () => {
    const server = createFakeServer({ now: () => START });
    registerWritingHandlers(server, { learnerLevel: () => 'A2', learnerInterests: () => [] });
    registerSyncPushHandlers(server);
    const tokenStore = createMemoryTokenStore();
    const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: server.fetch });
    await tokenStore.set(server.sessions.issue(ME));
    const repo = createApiWritingRepository(client);
    const push = createApiSyncPushSource(client);
    const id = '5d000000-0000-4000-8000-0000000000e1';
    const saveDraft = {
      id: '7e000000-0000-4000-8000-0000000000e1',
      kind: 'writing_draft',
      createdAt: new Date(START).toISOString(),
      payload: { draftId: id, promptSource: 'bank', promptQuestionId: TRAVEL_1, ragCacheId: null, title: null, text: ESSAY, baseUpdatedAt: null },
    } as SyncPushRecord;
    expect((await push.push('device-1', [saveDraft], false)).results[0]).toMatchObject({ status: 'accepted' });

    server.setScenario(WRITING_SCENARIOS.draftDeleted, true);
    await expect(repo.submit(bankSubmit(id))).rejects.toMatchObject({ status: 409, code: 'DRAFT_DELETED' });
    await expect(repo.getSubmission(id)).rejects.toMatchObject({ status: 404, code: 'SUBMISSION_NOT_FOUND' });
    // Nháp đã mất trên server: xóa lại chỉ là duplicate.
    const del = { id: '7e000000-0000-4000-8000-0000000000e2', kind: 'writing_draft_delete', createdAt: new Date(START).toISOString(), payload: { draftId: id } } as SyncPushRecord;
    expect((await push.push('device-1', [del], false)).results[0]).toMatchObject({ status: 'duplicate' });

    // Không còn nháp nào cùng id: như backend, nộp lại được nhận như bài mới, kể cả khi kịch bản còn bật.
    await expect(repo.submit(bankSubmit(id))).resolves.toEqual({ submissionId: id, status: 'pending' });
    // Bài nộp thẳng (không có nháp trên server) không bị kịch bản chặn.
    await expect(repo.submit(bankSubmit('5d000000-0000-4000-8000-0000000000e3'))).resolves.toMatchObject({ status: 'pending' });
  });
});
