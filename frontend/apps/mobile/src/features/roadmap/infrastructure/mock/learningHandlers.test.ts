import { describe, expect, it } from 'vitest';
import { createFakeServer } from '../../../../core/infrastructure/fakeServer';
import { BASE_STAR_TOTAL, learnerStats } from '../../../../core/infrastructure/fakeServer/learnerStats';
import { LEARNING_SCENARIOS, defineLearningScenarios, learningModel } from '../../../../core/infrastructure/fakeServer/learningModel';
import { createApiClient } from '../../../../core/infrastructure/http/createApiClient';
import { createMemoryTokenStore } from '../../../../core/infrastructure/http/tokenStore';
import { registerFinalTestHandlers } from '../../../finalTest/infrastructure/mock/finalTestHandlers';
import { registerHomeHandlers } from '../../../home/infrastructure/mock/homeHandlers';
import { registerLessonHandlers } from '../../../lesson/infrastructure/mock/lessonHandlers';
import { registerRoadmapHandlers } from './roadmapHandlers';

const ME = 'de5e0000-0000-4000-8000-000000000001';
const TRAVEL = '70000000-0000-4000-8000-000000000001';
const DAILY_A2 = '70000000-0000-4000-8000-000000000006';
const TECH_A2 = '70000000-0000-4000-8000-000000000007';
const lessonId = (topic: number, order: number) => `1e550000-0000-4000-8000-0000000000${topic}${order}`;
const NOW = Date.parse('2026-12-18T03:00:00Z');

async function setup() {
  const server = createFakeServer({ now: () => NOW });
  defineLearningScenarios(server);
  const model = learningModel(server);
  const deps = { learnerLevel: () => 'A2' as const, model };
  registerRoadmapHandlers(server, deps);
  registerHomeHandlers(server, deps);
  registerLessonHandlers(server, deps);
  registerFinalTestHandlers(server, deps);
  const tokenStore = createMemoryTokenStore();
  const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: server.fetch });
  await tokenStore.set(server.sessions.issue(ME));
  const stats = learnerStats(server);

  const roadmap = async () => (await client.GET('/roadmap')).data!.topics;
  const topic = async (id: string) => (await roadmap()).find((t) => t.topicId === id)!;

  async function doLesson(id: string, sessionId: string, mistakes = 0) {
    const lesson = (await client.GET('/lessons/{lessonId}', { params: { path: { lessonId: id } } })).data!;
    const questions = lesson.items.filter((i) => i.kind === 'question').map((i) => i.question!);
    const answers = questions.map((q, n) => ({ questionId: q.questionId!, answer: n < mistakes ? 'x' : q.correctAnswer!, attemptNo: 1 }));
    // Câu sai: làm tiếp tới khi đúng (lần 2), như app.
    for (let n = 0; n < mistakes; n++) answers.push({ questionId: questions[n]!.questionId!, answer: questions[n]!.correctAnswer!, attemptNo: 2 });
    return client.POST('/lessons/{lessonId}/complete', { params: { path: { lessonId: id } }, body: { sessionId, answers } });
  }
  const finishTopic = async (topicNo: number, sessionPrefix: string) => {
    for (const order of [1, 2, 3]) await doLesson(lessonId(topicNo, order), `${sessionPrefix}000000-0000-4000-8000-00000000000${order}`);
  };
  const sit = async (topicId: string, correct: boolean) => {
    const start = (await client.POST('/topics/{topicId}/final-test/start', { params: { path: { topicId } } })).data!;
    const model2 = model.finalTestQuestions(ME, topicId, start.unlockCycle, start.attemptNumber);
    const answers = start.questions.map((q) => ({ questionId: q.questionId, answer: correct ? model2.find((m) => m.questionId === q.questionId)!.correctAnswer : 'x' }));
    return { start, res: await client.POST('/topics/{topicId}/final-test/{attemptId}/submit', { params: { path: { topicId, attemptId: start.attemptId } }, body: { answers } }) };
  };
  return { server, client, roadmap, topic, doLesson, finishTopic, sit, stats };
}

describe('server giả: học chính theo seed', () => {
  it('learner 1 (A2): Travel đã xong, Daily Life mở bài 1, Technology khóa vì Topic trước', async () => {
    const { roadmap } = await setup();
    const [travel, daily, tech] = await roadmap();
    expect(travel).toMatchObject({ name: 'Travel', status: 'completed', finalTest: { status: 'passed' } });
    expect(travel!.lessons.map((l) => [l.status, l.starsEarned])).toEqual([['completed', 4], ['completed', 5], ['completed', 3]]);
    expect(daily).toMatchObject({ name: 'Daily Life', status: 'available', finalTest: { status: 'locked', lockReason: 'lessons_incomplete', attemptsAllowed: 3, starsRequiredToUnlock: 30 } });
    expect(daily!.lessons.map((l) => l.status)).toEqual(['not_started', 'locked', 'locked']);
    expect(tech).toMatchObject({ status: 'locked', lockReason: 'previous_topic' });
  });

  it('Home: tiếp tục Daily Life bài 1/3, từ vựng 3/9 bài, tổng quan đúng Lộ trình (API-79), tổng sao đúng sổ chung', async () => {
    const { client, roadmap } = await setup();
    const { data } = await client.GET('/home/summary');
    const topics = await roadmap();
    expect(data?.overall).toEqual({ done: topics.filter((t) => t.status === 'completed').length, total: topics.length });
    expect(data).toMatchObject({
      overall: { done: 1, total: 3 },
      cefrLevel: 'A2',
      starTotal: BASE_STAR_TOTAL,
      vocabulary: { done: 3, total: 9 },
      continueLesson: { topicId: DAILY_A2, topicName: 'Daily Life', topicOrder: 2, lessonId: lessonId(6, 1), lessonOrder: 1, lessonCount: 3 },
    });
  });

  it('Bài học: nội dung có thẻ và câu hỏi, không có tên bài; nộp đủ cộng sao một lần, gửi lại là duplicate', async () => {
    const { client, doLesson, topic, stats } = await setup();
    const got = (await client.GET('/lessons/{lessonId}', { params: { path: { lessonId: lessonId(6, 1) } } })).data!;
    expect(got).toMatchObject({ topicName: 'Daily Life', lessonOrder: 1, lessonCount: 3, status: 'not_started', maxIncorrectAttempts: 3 });
    expect(got).not.toHaveProperty('title');
    expect(got.items.filter((i) => i.kind === 'card')).toHaveLength(8);
    expect(got.items.filter((i) => i.kind === 'question')).toHaveLength(8);

    const first = await doLesson(lessonId(6, 1), 'aaaaaaaa-0000-4000-8000-000000000001', 2);
    expect(first.data).toMatchObject({ correctCount: 6, totalCount: 8, starsEarned: 3, previousBest: 0, starsAdded: 3, errorWordCount: 2, duplicate: false });
    expect(stats.totals(ME).starTotal).toBe(BASE_STAR_TOTAL + 3);
    expect((await topic(DAILY_A2)).lessons.map((l) => l.status)).toEqual(['completed', 'not_started', 'locked']);

    const again = await doLesson(lessonId(6, 1), 'aaaaaaaa-0000-4000-8000-000000000001', 2);
    expect(again.data).toMatchObject({ starsAdded: 3, duplicate: true });
    expect(stats.totals(ME).starTotal).toBe(BASE_STAR_TOTAL + 3);

    const better = await doLesson(lessonId(6, 1), 'aaaaaaaa-0000-4000-8000-000000000002', 0);
    expect(better.data).toMatchObject({ starsEarned: 5, previousBest: 3, starsAdded: 2 });
    const worse = await doLesson(lessonId(6, 1), 'aaaaaaaa-0000-4000-8000-000000000003', 4);
    expect(worse.data).toMatchObject({ starsEarned: 2, previousBest: 5, starsAdded: 0 });
  });

  it('Bài học: cùng sessionId khác nội dung → 409; thiếu câu → 422 LESSON_INCOMPLETE; bài khóa → 409 LESSON_LOCKED', async () => {
    const { client, doLesson } = await setup();
    await doLesson(lessonId(6, 1), 'bbbbbbbb-0000-4000-8000-000000000001', 0);
    const conflict = await doLesson(lessonId(6, 1), 'bbbbbbbb-0000-4000-8000-000000000001', 1);
    expect(conflict.error).toMatchObject({ error: { code: 'SESSION_ID_CONFLICT' } });
    const empty = await client.POST('/lessons/{lessonId}/complete', {
      params: { path: { lessonId: lessonId(6, 2) } },
      body: { sessionId: 'bbbbbbbb-0000-4000-8000-000000000002', answers: [] },
    });
    expect(empty.error).toMatchObject({ error: { code: 'LESSON_INCOMPLETE', details: { total: 8, unresolved: 8 } } });
    const locked = await doLesson(lessonId(6, 3), 'bbbbbbbb-0000-4000-8000-000000000003', 0);
    expect(locked.error).toMatchObject({ error: { code: 'LESSON_LOCKED' } });
  });

  it('Final Test: đạt thì mở Topic kế, không cộng sao; trượt hết 3 lượt thì khóa, đủ 30 sao mở thêm 1 lượt', async () => {
    const { client, topic, finishTopic, sit, stats, server } = await setup();
    await finishTopic(6, 'cccccccc');
    expect((await topic(DAILY_A2)).finalTest).toMatchObject({ status: 'available', attemptsUsed: 0 });
    const starsBefore = stats.totals(ME).starTotal;

    for (let n = 1; n <= 3; n++) {
      const { start, res } = await sit(DAILY_A2, false);
      expect(start.questions).toHaveLength(20);
      expect(res.data).toMatchObject({ passed: false, attemptNumber: n, attemptsRemaining: 3 - n, recommendedLessons: expect.any(Array) });
    }
    expect(stats.totals(ME).starTotal).toBe(starsBefore);
    expect((await topic(DAILY_A2))).toMatchObject({ status: 'locked', lockReason: 'final_test_failed', finalTest: { status: 'locked', lockReason: 'final_test_failed', attemptsUsed: 3 } });
    const locked = await client.POST('/topics/{topicId}/final-test/start', { params: { path: { topicId: DAILY_A2 } } });
    expect(locked.error).toMatchObject({ error: { code: 'FINAL_TEST_LOCKED', details: { starsEarnedSinceLock: 0, starsRequiredToUnlock: 30 } } });

    stats.record(ME, 'daily_challenge', 'dddddddd-0000-4000-8000-000000000001', 12);
    expect((await topic(DAILY_A2)).finalTest).toMatchObject({ status: 'locked', starsEarnedSinceLock: 12 });
    stats.record(ME, 'weekly_challenge', 'dddddddd-0000-4000-8000-000000000002', 18);
    expect((await topic(DAILY_A2)).finalTest).toMatchObject({ status: 'available', unlockCycle: 2, attemptsUsed: 0, attemptsAllowed: 1 });

    const { res } = await sit(DAILY_A2, true);
    expect(res.data).toMatchObject({ passed: true, score: 100, topicStatus: 'completed', unlockedTopic: { topicId: TECH_A2, name: 'Technology', orderIndex: 3 }, recommendedLessons: [] });
    expect(res.data!.wordsAddedToReview).toBeGreaterThan(0);
    expect((await topic(TECH_A2)).status).toBe('available');
    expect(server.now()).toBe(NOW);
  });

  it('Final Test: gửi lại (kể cả đáp án khác) trả 200 kèm kết quả cũ (API-64); bắt đầu lại khi đang dở trả đúng lượt đó', async () => {
    const { client, finishTopic, sit } = await setup();
    await finishTopic(6, 'eeeeeeee');
    const a = (await client.POST('/topics/{topicId}/final-test/start', { params: { path: { topicId: DAILY_A2 } } })).data!;
    const b = (await client.POST('/topics/{topicId}/final-test/start', { params: { path: { topicId: DAILY_A2 } } })).data!;
    expect(b).toMatchObject({ attemptId: a.attemptId, resumed: true });
    expect(b.questions.map((q) => q.questionId)).toEqual(a.questions.map((q) => q.questionId));
    const body = { answers: a.questions.map((q) => ({ questionId: q.questionId, answer: 'x' })) };
    const params = { params: { path: { topicId: DAILY_A2, attemptId: a.attemptId } } };
    const first = await client.POST('/topics/{topicId}/final-test/{attemptId}/submit', { ...params, body });
    const again = await client.POST('/topics/{topicId}/final-test/{attemptId}/submit', { ...params, body });
    expect(again.data).toEqual(first.data);
    const other = await client.POST('/topics/{topicId}/final-test/{attemptId}/submit', { ...params, body: { answers: [] } });
    expect(other.response.status).toBe(200);
    expect(other.data).toEqual(first.data);
    const res = await client.GET('/topics/{topicId}/final-test/{attemptId}/result', params);
    expect(res.data).toMatchObject({ score: 0, passed: false });
    expect(await sit(DAILY_A2, false)).toBeTruthy();
  });

  it('Final Test: chưa học xong → 409 LESSONS_INCOMPLETE; Topic khóa vì Topic trước → 409 TOPIC_LOCKED', async () => {
    const { client } = await setup();
    const incomplete = await client.POST('/topics/{topicId}/final-test/start', { params: { path: { topicId: DAILY_A2 } } });
    expect(incomplete.error).toMatchObject({ error: { code: 'LESSONS_INCOMPLETE' } });
    const locked = await client.POST('/topics/{topicId}/final-test/start', { params: { path: { topicId: TECH_A2 } } });
    expect(locked.error).toMatchObject({ error: { code: 'TOPIC_LOCKED' } });
    const passed = await client.POST('/topics/{topicId}/final-test/start', { params: { path: { topicId: TRAVEL } } });
    expect(passed.error).toMatchObject({ error: { code: 'FINAL_TEST_PASSED' } });
  });

  it('kịch bản: finalTest.locked, finalTest.lastAttempt, finalTest.ready, roadmap.empty, home.noChallenge', async () => {
    const { server, client, topic } = await setup();
    server.setScenario(LEARNING_SCENARIOS.finalTestLocked, true);
    expect((await topic(DAILY_A2)).finalTest).toMatchObject({ status: 'locked', lockReason: 'final_test_failed', attemptsUsed: 3, starsEarnedSinceLock: 18, starsRequiredToUnlock: 30 });
    const attempts = (await client.GET('/topics/{topicId}/final-test/attempts', { params: { path: { topicId: DAILY_A2 } } })).data!;
    expect(attempts).toMatchObject({ finalTestStatus: 'locked', attemptsRemaining: 0, passPercent: 80 });
    expect(attempts.attempts.map((a) => a.score)).toEqual([55, 65, 70]);
    server.setScenario(LEARNING_SCENARIOS.finalTestLocked, false);

    server.setScenario(LEARNING_SCENARIOS.finalTestLastAttempt, true);
    expect((await topic(DAILY_A2)).finalTest).toMatchObject({ status: 'available', attemptsUsed: 1, attemptsAllowed: 3 });
    server.setScenario(LEARNING_SCENARIOS.finalTestLastAttempt, false);

    server.setScenario(LEARNING_SCENARIOS.finalTestReady, true);
    expect((await topic(DAILY_A2)).finalTest).toMatchObject({ status: 'available', attemptsUsed: 0 });
    server.setScenario(LEARNING_SCENARIOS.finalTestReady, false);

    server.setScenario(LEARNING_SCENARIOS.roadmapEmpty, true);
    expect((await client.GET('/roadmap')).data!.topics).toEqual([]);
    expect((await client.GET('/home/summary')).data).toMatchObject({ overall: null, vocabulary: { done: 0, total: 0 }, continueLesson: null });
    server.setScenario(LEARNING_SCENARIOS.roadmapEmpty, false);

    expect((await client.GET('/home/summary')).data).not.toHaveProperty('challenge');
  });
});
