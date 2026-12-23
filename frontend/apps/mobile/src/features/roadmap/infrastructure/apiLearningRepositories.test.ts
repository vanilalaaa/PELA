import { describe, expect, it } from 'vitest';
import { createFakeServer } from '../../../core/infrastructure/fakeServer';
import { LEARNING_SCENARIOS, defineLearningScenarios, learningModel } from '../../../core/infrastructure/fakeServer/learningModel';
import { createApiClient } from '../../../core/infrastructure/http/createApiClient';
import { createMemoryTokenStore } from '../../../core/infrastructure/http/tokenStore';
import { createApiFinalTestRepository } from '../../finalTest/infrastructure/ApiFinalTestRepository';
import { registerFinalTestHandlers } from '../../finalTest/infrastructure/mock/finalTestHandlers';
import { createApiHomeRepository } from '../../home/infrastructure/ApiHomeRepository';
import { registerHomeHandlers } from '../../home/infrastructure/mock/homeHandlers';
import { createApiLessonRepository } from '../../lesson/infrastructure/ApiLessonRepository';
import { registerLessonHandlers } from '../../lesson/infrastructure/mock/lessonHandlers';
import { createApiRoadmapRepository } from './ApiRoadmapRepository';
import { registerRoadmapHandlers } from './mock/roadmapHandlers';
import { registerListeningHandlers } from '../../listening/infrastructure/mock/listeningHandlers';
import { registerWritingHandlers } from '../../writing/infrastructure/mock/writingHandlers';

const ME = 'de5e0000-0000-4000-8000-000000000001';
const DAILY_A2 = '70000000-0000-4000-8000-000000000006';
const NOW = Date.parse('2026-12-18T03:00:00Z');
const lessonId = (order: number) => `1e550000-0000-4000-8000-00000000006${order}`;

async function setup(level: 'A2' | 'B1' = 'A2', skills = false) {
  const server = createFakeServer({ now: () => NOW });
  defineLearningScenarios(server);
  const model = learningModel(server);
  const deps = { learnerLevel: () => level, model };
  registerRoadmapHandlers(server, deps);
  registerHomeHandlers(server, deps);
  registerLessonHandlers(server, deps);
  registerFinalTestHandlers(server, deps);
  if (skills) {
    registerListeningHandlers(server);
    registerWritingHandlers(server, { learnerLevel: () => level });
  }
  const tokenStore = createMemoryTokenStore();
  const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: server.fetch });
  await tokenStore.set(server.sessions.issue(ME));
  return {
    server,
    home: createApiHomeRepository(client),
    roadmap: createApiRoadmapRepository(client),
    lesson: createApiLessonRepository(client),
    finalTest: createApiFinalTestRepository(client),
  };
}

describe('Api*Repository (server giả): Home, Lộ trình', () => {
  it('Home: chuyển DTO sang domain, không có tên bài, thử thách có thể null', async () => {
    const { home, server } = await setup();
    const s = await home.getSummary();
    expect(s).toMatchObject({ cefrLevel: 'A2', skills: { vocabulary: { done: 3, total: 9 } }, continueLesson: { topicName: 'Daily Life', lessonOrder: 1, lessonCount: 3 } });
    // Không đăng ký server giả Nghe, Viết: cấp coi như chưa có nội dung → kỹ năng vắng (ẩn).
    expect(s.skills).not.toHaveProperty('listening');
    expect(s.skills).not.toHaveProperty('writing');
    expect(s.continueLesson).not.toHaveProperty('lessonTitle');
    expect(s.challenge).toBeNull();
    server.setScenario(LEARNING_SCENARIOS.homeNoChallenge, true);
    expect((await home.getSummary()).challenge).toBeNull();
  });

  it('Home: Nghe, Viết theo SRS 4.2.3 (API-23) khi cấp có bài nghe và đề Writing; chưa làm thì done 0', async () => {
    const { home } = await setup('A2', true);
    const s = await home.getSummary();
    expect(s.skills.listening?.total).toBeGreaterThan(0);
    expect(s.skills.writing).toEqual({ done: 0, total: expect.any(Number) });
    expect(s.skills.writing!.total).toBeGreaterThan(0);
  });

  it('Lộ trình: cấp, topic, bài không có tên, sao tốt nhất, lý do khóa', async () => {
    const { roadmap } = await setup();
    const r = await roadmap.getRoadmap();
    expect(r.cefrLevel).toBe('A2');
    expect(r.topics.map((t) => [t.name, t.status, t.lockReason])).toEqual([['Travel', 'completed', null], ['Daily Life', 'available', null], ['Technology', 'locked', 'previous_topic']]);
    expect(r.topics[0]!.lessons.map((l) => l.starsEarned)).toEqual([4, 5, 3]);
    expect(r.topics[1]!.lessons[0]).toMatchObject({ topicId: DAILY_A2, orderIndex: 1, progress: null, status: 'not_started', starsEarned: 0 });
    expect(r.topics[1]!.lessons[0]).not.toHaveProperty('title');
    expect(r.topics[1]!.finalTest).toMatchObject({ status: 'locked', attemptsAllowed: 3, starsRequiredToUnlock: 30 });
  });
});

describe('Api*Repository (server giả): Bài học', () => {
  it('nội dung: thẻ và câu hỏi, câu nghe lấy audio từ thẻ, ngưỡng sao 5 mức, dữ liệu từ để giải thích (API-62)', async () => {
    const { lesson } = await setup();
    const c = await lesson.getLesson(lessonId(1));
    expect(c).toMatchObject({ topicName: 'Daily Life', lessonOrder: 1, lessonCount: 3, starBands: [20, 40, 60, 80, 100], bestStars: null });
    expect(c).not.toHaveProperty('title');
    expect(c.vocabulary).toHaveLength(8);
    const questions = c.items.filter((i) => i.kind === 'question');
    expect(questions).toHaveLength(8);
    expect(questions.every((q) => q.kind === 'question' && q.correctAnswer && q.wordInfo?.word && q.wordInfo.meaning)).toBe(true);
    const listen = questions.find((q) => q.kind === 'question' && q.type === 'listen_choose');
    if (listen?.kind === 'question') expect(listen.audioUrl).toMatch(/^mock:\/\/audio\//);
  });

  it('nộp: kết quả domain; gửi lại cùng nội dung vẫn ra kết quả; thiếu câu → 422 LESSON_INCOMPLETE', async () => {
    const { lesson, server } = await setup();
    const c = await lesson.getLesson(lessonId(1));
    const answers = c.items.flatMap((i) => (i.kind === 'question' ? [{ questionId: i.itemId, answer: i.correctAnswer, answeredAt: '2026-12-18T03:00:00Z', attemptNo: 1 }] : []));
    const input = { sessionId: 'a0000000-0000-4000-8000-000000000001', lessonId: lessonId(1), startedAt: '2026-12-18T02:50:00Z', completedAt: null, answers };
    expect(await lesson.submit(input)).toEqual({ lessonId: lessonId(1), correctCount: 8, totalCount: 8, starsEarned: 5, starsAdded: 5 });
    expect(await lesson.submit(input)).toMatchObject({ starsEarned: 5 });
    await expect(lesson.submit({ ...input, sessionId: 'a0000000-0000-4000-8000-000000000002', answers: [] })).rejects.toMatchObject({ status: 422, code: 'LESSON_INCOMPLETE', details: { total: 8, unresolved: 8 } });
    server.setScenario(LEARNING_SCENARIOS.lessonSessionExpired, true);
    await expect(lesson.submit({ ...input, sessionId: 'a0000000-0000-4000-8000-000000000003' })).rejects.toMatchObject({ status: 422, code: 'OFFLINE_SESSION_EXPIRED' });
  });

  it('làm lại bài ở cấp thấp hơn cấp hiện tại: sao tốt nhất lấy từ Lộ trình (3), chỉ cộng phần tăng (BR-20)', async () => {
    const { lesson } = await setup('B1');
    const c = await lesson.getLesson(lessonId(1));
    expect(c.bestStars).toBe(3);
    const answers = c.items.flatMap((i) => (i.kind === 'question' ? [{ questionId: i.itemId, answer: i.correctAnswer, answeredAt: '2026-12-18T03:00:00Z', attemptNo: 1 }] : []));
    const r = await lesson.submit({ sessionId: 'a0000000-0000-4000-8000-000000000011', lessonId: lessonId(1), startedAt: '2026-12-18T02:50:00Z', completedAt: null, answers });
    expect(r).toMatchObject({ starsEarned: 5, starsAdded: 2 });
  });
});

describe('Api*Repository (server giả): Final Test', () => {
  it('trạng thái ghép từ Topic và lượt thi; kịch bản khóa có bài nên ôn không kèm tên bài', async () => {
    const { finalTest, server } = await setup();
    expect(await finalTest.getStatus(DAILY_A2)).toMatchObject({ topicName: 'Daily Life', topicOrder: 2, passPercent: 80, locked: false, lockReason: 'lessons_incomplete', passed: false, attemptsUsed: 0, recommendedLessons: [] });
    server.setScenario(LEARNING_SCENARIOS.finalTestReady, true);
    expect(await finalTest.getStatus(DAILY_A2)).toMatchObject({ locked: false, lockReason: null });
    server.setScenario(LEARNING_SCENARIOS.finalTestReady, false);
    server.setScenario(LEARNING_SCENARIOS.finalTestLocked, true);
    const s = await finalTest.getStatus(DAILY_A2);
    expect(s).toMatchObject({ locked: true, lockReason: 'final_test_failed', attemptsUsed: 3, attemptsAllowed: 3, starsEarnedSinceLock: 18, starsRequiredToUnlock: 30 });
    expect(s.recommendedLessons.map((l) => [l.order, l.missedCount])).toEqual([[1, 3], [2, 1]]);
    expect(s.recommendedLessons[0]).not.toHaveProperty('title');
    await expect(finalTest.start(DAILY_A2)).rejects.toMatchObject({ status: 423, code: 'FINAL_TEST_LOCKED' });
  });

  it('thi: 20 câu theo vị trí, không có đáp án; trượt có kết quả + trạng thái; nộp lại (đáp án khác) → 200 kèm kết quả cũ (API-64)', async () => {
    const { finalTest, server } = await setup();
    server.setScenario(LEARNING_SCENARIOS.finalTestReady, true);
    const paper = await finalTest.start(DAILY_A2);
    expect(paper.questions).toHaveLength(20);
    expect(JSON.stringify(paper)).not.toContain('correctAnswer');
    const answers = paper.questions.map((q) => ({ questionId: q.questionId, answer: 'x', answeredAt: '2026-12-18T03:00:00Z' }));
    const r = await finalTest.submit({ attemptId: paper.attemptId, topicId: DAILY_A2, answers });
    expect(r).toMatchObject({ passed: false, attemptNumber: 1, score: 0, status: { attemptsUsed: 1, attemptsAllowed: 3, locked: false }, unlockedTopic: null });
    expect(r.recommendedLessons.length).toBeGreaterThan(0);
    expect(await finalTest.submit({ attemptId: paper.attemptId, topicId: DAILY_A2, answers: [] })).toMatchObject({ attemptId: paper.attemptId, score: 0, correctCount: 0, totalCount: 20 });
  });

  it('Final Test có câu nghe phát được (audioUrl) như backend; kịch bản finalTest.noAudio: câu nghe vẫn có, audioUrl = null, vẫn đủ 20 câu và chấm được', async () => {
    const { finalTest, server } = await setup();
    server.setScenario(LEARNING_SCENARIOS.finalTestReady, true);
    const withAudio = await finalTest.start(DAILY_A2);
    const listen = withAudio.questions.filter((q) => q.type === 'listen_choose');
    expect(withAudio.questions).toHaveLength(20);
    expect(listen.length).toBeGreaterThan(0);
    expect(listen.every((q) => /^mock:\/\/audio\//.test(q.audioUrl ?? ''))).toBe(true);
    await finalTest.submit({ attemptId: withAudio.attemptId, topicId: DAILY_A2, answers: [] });

    server.setScenario(LEARNING_SCENARIOS.finalTestNoAudio, true);
    const noAudio = await finalTest.start(DAILY_A2);
    const silent = noAudio.questions.filter((q) => q.type === 'listen_choose');
    expect(noAudio.questions).toHaveLength(20);
    expect(silent.length).toBeGreaterThan(0);
    expect(silent.every((q) => q.audioUrl === null)).toBe(true);
    const answers = noAudio.questions.map((q) => ({ questionId: q.questionId, answer: 'x', answeredAt: '2026-12-18T03:00:00Z' }));
    expect(await finalTest.submit({ attemptId: noAudio.attemptId, topicId: DAILY_A2, answers })).toMatchObject({ totalCount: 20 });
  });

  it('kịch bản finalTest.pass: ép đạt 18/20 (90%), mở Topic kế tiếp, không cộng sao (BR-10)', async () => {
    const { finalTest, server } = await setup();
    server.setScenario(LEARNING_SCENARIOS.finalTestReady, true);
    server.setScenario(LEARNING_SCENARIOS.finalTestPass, true);
    const paper = await finalTest.start(DAILY_A2);
    const answers = paper.questions.map((q) => ({ questionId: q.questionId, answer: 'x', answeredAt: '2026-12-18T03:00:00Z' }));
    const r = await finalTest.submit({ attemptId: paper.attemptId, topicId: DAILY_A2, answers });
    expect(r).toMatchObject({ passed: true, score: 90, correctCount: 18, totalCount: 20, unlockedTopic: { name: 'Technology', order: 3 } });
  });

  it('kịch bản finalTest.fail: ép trượt 14/20 (70%); trượt đủ 3 lượt thì khóa', async () => {
    const { finalTest, server } = await setup();
    server.setScenario(LEARNING_SCENARIOS.finalTestReady, true);
    server.setScenario(LEARNING_SCENARIOS.finalTestFail, true);
    let last;
    for (let n = 1; n <= 3; n += 1) {
      const paper = await finalTest.start(DAILY_A2);
      const answers = paper.questions.map((q) => ({ questionId: q.questionId, answer: 'x', answeredAt: '2026-12-18T03:00:00Z' }));
      last = await finalTest.submit({ attemptId: paper.attemptId, topicId: DAILY_A2, answers });
      expect(last).toMatchObject({ passed: false, score: 70, correctCount: 14, attemptNumber: n });
    }
    expect(last!.status).toMatchObject({ locked: true, attemptsUsed: 3 });
    await expect(finalTest.start(DAILY_A2)).rejects.toMatchObject({ status: 423, code: 'FINAL_TEST_LOCKED' });
  });
});
