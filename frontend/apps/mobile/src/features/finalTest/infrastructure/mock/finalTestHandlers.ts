import type { CefrLevel } from '../../../../domain/types';
import { fail, reply, type FakeServer } from '../../../../core/infrastructure/fakeServer';
import {
  LEARNING_SCENARIOS,
  LEARNING_SETTINGS,
  type AttemptRec,
  type LearningModel,
  type TopicView,
} from '../../../../core/infrastructure/fakeServer/learningModel';
import type { FinalTestAttemptsPendingDto, FinalTestPaperDto } from '../../../../core/infrastructure/http/pendingContracts';
import { learnerStats } from '../../../../core/infrastructure/fakeServer/learnerStats';

/**
 * `/topics/{id}/final-test/*` của server giả (UC-07, BR-10, BR-20, BR-23): 20 câu rút từ từ vựng của Topic, chấm lại từ
 * đáp án thô, đạt từ 80% thì mở Topic kế, trượt hết 3 lượt thì khóa tới khi kiếm đủ 30 sao (mỗi chu kỳ mở khóa chỉ 1 lượt).
 * Final Test không cộng sao (BR-10). `passPercent` và `audioUrl` của câu là trường tạm API-50, API-63; nộp lại lượt đã chấm trả 200 kèm
 * kết quả cũ (idempotent, như FinalTestService.submit).
 */

export interface FinalTestHandlerDeps {
  learnerLevel: () => CefrLevel | null | Promise<CefrLevel | null>;
  model: LearningModel;
}

const typed = (type: string) => type === 'spelling' || type === 'fill_blank';

export function registerFinalTestHandlers(server: FakeServer, deps: FinalTestHandlerDeps): void {
  const stats = learnerStats(server);

  const ftView = async (userId: string, topicId: string): Promise<TopicView> => deps.model.topicView(userId, topicId, (await deps.learnerLevel())!);
  const realProgress = (userId: string, topicId: string) => {
    const user = deps.model.write(userId);
    return (user.topics[topicId] ??= { cycle: 1, passed: false, lockBase: null, attempts: [] });
  };

  server.on('GET /topics/{topicId}/final-test/attempts', async (req) => {
    if (!(await deps.learnerLevel())) return fail(409, 'ONBOARDING_INCOMPLETE');
    const topicId = req.params.topicId!;
    if (!deps.model.topicById(topicId)) return fail(404, 'TOPIC_NOT_FOUND');
    const userId = req.userId!;
    const view = await ftView(userId, topicId);
    const level = (await deps.learnerLevel())!;
    const progress = deps.model.view(userId, level).topics[topicId];
    const ft = view.finalTest;
    const body: FinalTestAttemptsPendingDto = {
      topicId,
      finalTestStatus: ft.status,
      lockReason: ft.lockReason ?? null,
      unlockCycle: ft.unlockCycle,
      attemptsUsed: ft.attemptsUsed,
      attemptsAllowed: ft.attemptsAllowed,
      attemptsRemaining: ft.status === 'available' ? ft.attemptsAllowed - ft.attemptsUsed : 0,
      starsEarnedSinceLock: ft.starsEarnedSinceLock,
      starsRequiredToUnlock: ft.starsRequiredToUnlock,
      passPercent: ft.passPercent,
      attempts: (progress?.attempts ?? []).map((a) => ({
        attemptId: a.attemptId,
        unlockCycle: a.cycle,
        attemptNumber: a.number,
        status: a.status,
        score: a.score ?? null,
        passed: a.passed ?? null,
        attemptedAt: new Date(a.startedAt).toISOString(),
        submittedAt: a.submittedAt ? new Date(a.submittedAt).toISOString() : null,
      })),
    };
    return reply(200, body);
  });

  server.on('POST /topics/{topicId}/final-test/start', async (req) => {
    if (!(await deps.learnerLevel())) return fail(409, 'ONBOARDING_INCOMPLETE');
    const topicId = req.params.topicId!;
    const topic = deps.model.topicById(topicId);
    if (!topic) return fail(404, 'TOPIC_NOT_FOUND');
    if (server.isScenario(LEARNING_SCENARIOS.finalTestUnavailable)) return fail(503, 'FINAL_TEST_UNAVAILABLE');
    const userId = req.userId!;
    const { finalTest: ft } = await ftView(userId, topicId);
    if (ft.status === 'passed') return fail(409, 'FINAL_TEST_PASSED');
    if (ft.lockReason === 'previous_topic' || ft.lockReason === 'level_locked') return fail(409, 'TOPIC_LOCKED');
    if (ft.lockReason === 'lessons_incomplete') return fail(409, 'LESSONS_INCOMPLETE');
    if (ft.lockReason === 'final_test_failed') {
      return fail(423, 'FINAL_TEST_LOCKED', { details: { starsEarnedSinceLock: ft.starsEarnedSinceLock, starsRequiredToUnlock: ft.starsRequiredToUnlock } });
    }
    const progress = realProgress(userId, topicId);
    const now = server.now();
    let attempt = progress.attempts.find((a) => a.cycle === progress.cycle && a.status === 'in_progress');
    const resumed = Boolean(attempt);
    if (!attempt) {
      const number = ft.attemptsUsed + 1;
      attempt = {
        attemptId: server.nextId('a77e0000'),
        cycle: progress.cycle,
        number,
        status: 'in_progress',
        startedAt: now,
        deadlineAt: now + LEARNING_SETTINGS.finalTestMinutes * 60_000,
        questions: deps.model.finalTestQuestions(userId, topicId, progress.cycle, number),
      };
      progress.attempts.push(attempt);
      deps.model.save();
    }
    const noAudio = server.isScenario(LEARNING_SCENARIOS.finalTestNoAudio);
    const body: FinalTestPaperDto = {
      attemptId: attempt.attemptId,
      topicId,
      unlockCycle: attempt.cycle,
      attemptNumber: attempt.number,
      attemptsAllowed: ft.attemptsAllowed,
      questions: attempt.questions.map((q) => ({
        questionId: q.questionId,
        position: q.position,
        vocabId: q.vocabId,
        type: q.type as FinalTestPaperDto['questions'][number]['type'],
        prompt: q.prompt,
        options: q.options,
        hint: q.hint,
        answerLength: q.answerLength,
        // Kịch bản `finalTest.noAudio`: giống backend hiện tại, câu nghe không kèm audioUrl (API-63).
        audioUrl: q.type === 'listen_choose' && noAudio ? null : q.audioUrl,
      })),
      deadlineAt: new Date(attempt.deadlineAt).toISOString(),
      serverTime: new Date(now).toISOString(),
      resumed,
    };
    return reply(200, body);
  });

  const findAttempt = (userId: string, topicId: string, attemptId: string): AttemptRec | undefined =>
    realProgress(userId, topicId).attempts.find((a) => a.attemptId === attemptId);

  server.on('POST /topics/{topicId}/final-test/{attemptId}/submit', async (req) => {
    const level = await deps.learnerLevel();
    if (!level) return fail(409, 'ONBOARDING_INCOMPLETE');
    const { topicId, attemptId } = req.params as { topicId: string; attemptId: string };
    const topic = deps.model.topicById(topicId);
    if (!topic) return fail(404, 'TOPIC_NOT_FOUND');
    const userId = req.userId!;
    const attempt = findAttempt(userId, topicId, attemptId);
    if (!attempt) return fail(404, 'ATTEMPT_NOT_FOUND');
    const body = req.body as { answers?: { questionId: string; answer?: string | null }[] } | undefined;
    if (!Array.isArray(body?.answers)) return fail(422, 'VALIDATION_FAILED', { details: [{ field: 'answers', message: 'required' }] });
    if (attempt.status === 'submitted') {
      // Lượt đã chấm: trả 200 kèm kết quả cũ, kể cả khi đáp án gửi lại khác (backend idempotent).
      return attempt.result ? reply(200, attempt.result) : fail(409, 'ATTEMPT_ALREADY_SUBMITTED');
    }
    const given = new Map(body.answers.map((a) => [a.questionId, a.answer ?? '']));
    const missed: Record<string, number> = {};
    let correctCount = 0;
    for (const q of attempt.questions) {
      const value = given.get(q.questionId) ?? '';
      const right = typed(q.type) ? value.trim().toLowerCase() === q.correctAnswer.toLowerCase() : value === q.correctAnswer;
      if (right) correctCount += 1;
      else {
        const lessonId = deps.model.wordsOfTopic(topicId).find((w) => w.vocabId === q.vocabId)?.lessonId;
        if (lessonId) missed[lessonId] = (missed[lessonId] ?? 0) + 1;
      }
    }
    const totalCount = attempt.questions.length;
    // Kịch bản `finalTest.pass` / `finalTest.fail` ép điểm chấm (thử màn 26 và 26c mà không cần làm đúng cả bài).
    const forced = server.isScenario(LEARNING_SCENARIOS.finalTestPass) ? 90 : server.isScenario(LEARNING_SCENARIOS.finalTestFail) ? 70 : null;
    if (forced !== null) correctCount = Math.round((forced * totalCount) / 100);
    const score = totalCount === 0 ? 0 : Math.round((correctCount * 100) / totalCount);
    const passed = score >= LEARNING_SETTINGS.finalTestPassPercent;
    const progress = realProgress(userId, topicId);
    const now = server.now();
    Object.assign(attempt, { status: 'submitted', submittedAt: now, score, correctCount, passed, missedByLesson: missed });
    const used = progress.attempts.filter((a) => a.cycle === progress.cycle).length;
    const allowed = progress.cycle <= 1 ? LEARNING_SETTINGS.finalTestMaxAttempts : 1;
    const locked = !passed && used >= allowed;
    if (passed) progress.passed = true;
    else if (locked) progress.lockBase = stats.totals(userId).starTotal;
    const next = deps.model.levelTopics(topic.level).find((t) => t.orderIndex === topic.orderIndex + 1);
    const recommendedLessons = passed
      ? []
      : Object.entries(missed)
          .map(([lessonId, missedCount]) => ({ lessonId, orderIndex: deps.model.lessonById(lessonId)!.orderIndex, missedCount }))
          .sort((a, b) => b.missedCount - a.missedCount || a.orderIndex - b.orderIndex);
    const result = {
      attemptId,
      topicId,
      status: 'submitted',
      unlockCycle: attempt.cycle,
      attemptNumber: attempt.number,
      score,
      correctCount,
      totalCount,
      passed,
      topicStatus: passed ? 'completed' : locked ? 'locked' : 'in_progress',
      attemptsRemaining: passed || locked ? 0 : allowed - used,
      recommendedLessons,
      unlockedTopic: passed && next ? { topicId: next.topicId, name: next.name, orderIndex: next.orderIndex } : null,
      wordsAddedToReview: passed ? deps.model.wordsOfTopic(topicId).length : 0,
      newLevel: null,
      submittedAt: new Date(now).toISOString(),
    };
    attempt.result = result;
    deps.model.save();
    return reply(200, result);
  });

  server.on('GET /topics/{topicId}/final-test/{attemptId}/result', async (req) => {
    if (!(await deps.learnerLevel())) return fail(409, 'ONBOARDING_INCOMPLETE');
    const { topicId, attemptId } = req.params as { topicId: string; attemptId: string };
    if (!deps.model.topicById(topicId)) return fail(404, 'TOPIC_NOT_FOUND');
    const level = (await deps.learnerLevel())!;
    const attempt =
      findAttempt(req.userId!, topicId, attemptId) ?? deps.model.view(req.userId!, level).topics[topicId]?.attempts.find((a) => a.attemptId === attemptId);
    if (!attempt) return fail(404, 'ATTEMPT_NOT_FOUND');
    if (attempt.status !== 'submitted') return fail(409, 'ATTEMPT_IN_PROGRESS');
    if (attempt.result) return reply(200, attempt.result);
    // Lượt do kịch bản dev dựng: tạo kết quả từ số liệu có sẵn.
    const recommended = Object.entries(attempt.missedByLesson ?? {})
      .filter(([, n]) => n > 0)
      .map(([lessonId, missedCount]) => ({ lessonId, orderIndex: deps.model.lessonById(lessonId)!.orderIndex, missedCount }))
      .sort((a, b) => b.missedCount - a.missedCount || a.orderIndex - b.orderIndex);
    return reply(200, {
      attemptId,
      topicId,
      status: 'submitted',
      unlockCycle: attempt.cycle,
      attemptNumber: attempt.number,
      score: attempt.score ?? 0,
      correctCount: attempt.correctCount ?? 0,
      totalCount: LEARNING_SETTINGS.finalTestQuestionCount,
      passed: false,
      topicStatus: 'in_progress',
      attemptsRemaining: 0,
      recommendedLessons: recommended,
      unlockedTopic: null,
      wordsAddedToReview: 0,
      newLevel: null,
      submittedAt: new Date(attempt.submittedAt ?? server.now()).toISOString(),
    });
  });
}
