import { fail, reply, type FakeServer } from '../../../../core/infrastructure/fakeServer';
import {
  LEVEL_SCENARIOS,
  LEVEL_SETTINGS,
  fallbackLevel,
  levelBelow,
  type AssessmentAttempt,
  type LevelModel,
} from '../../../../core/infrastructure/fakeServer/levelModel';

/**
 * `/placement-test/*` của server giả (UC-03, BR-19): chỉ cho cấp định hướng từ A2; đề thấp hơn một bậc, 10–15 câu sinh bằng
 * `generateItems`; một lượt duy nhất; đạt (≥ 80%) giữ cấp định hướng, trượt xếp theo `placement.fallback_tiers`.
 * `deadlineAt` chỉ để đóng bài bỏ dở (`assessment.abandon_timeout_minutes`); nộp sau hạn → `expired`, vẫn chấm và xếp cấp.
 */

export function registerPlacementHandlers(server: FakeServer, model: LevelModel): void {
  const questionDtos = (a: AssessmentAttempt) =>
    model.questions('placement', a).map((q) => ({
      questionId: q.questionId,
      position: q.position,
      type: q.type as 'mcq' | 'fill_blank',
      prompt: q.prompt,
      options: q.options,
      hint: q.hint,
      answerLength: q.answerLength,
    }));

  /** Chấm và xếp cấp (kể cả bài bỏ dở quá hạn: câu chưa làm tính sai). */
  const grade = (a: AssessmentAttempt, answers: { questionId: string; answer?: string | null }[]) => {
    const items = model.questions('placement', a);
    const given = new Map(answers.map((x) => [x.questionId, x.answer]));
    const total = items.length;
    let correct = items.filter((q) => given.get(q.questionId) === q.correctAnswer).length;
    if (server.isScenario(LEVEL_SCENARIOS.placementPass)) correct = total;
    else if (server.isScenario(LEVEL_SCENARIOS.placementFail)) correct = Math.floor(total * 0.3);
    // Đạt/trượt và cấp dự phòng so theo cận dưới, không làm tròn (BR-19).
    const passed = correct * 100 >= LEVEL_SETTINGS.placementPassPercent * total;
    const placed = passed ? a.level : fallbackLevel(a.level, correct, total);
    const now = new Date(server.now()).toISOString();
    const s = model.state();
    a.result = {
      attemptId: a.attemptId,
      status: server.now() > Date.parse(a.deadlineAt) ? 'expired' : 'submitted',
      orientedLevel: a.level,
      testedLevel: a.testedLevel,
      score: Math.floor((correct * 100) / total),
      correctCount: correct,
      totalQuestions: total,
      passed,
      placedLevel: placed,
      attemptedAt: a.startedAt,
      submittedAt: now,
    };
    s.cefrLevel = placed;
    s.onboardingStatus = 'done';
    model.commit();
    return a.result;
  };

  const expired = (a: AssessmentAttempt) => server.now() > Date.parse(a.deadlineAt);

  server.on('POST /placement-test/start', () => {
    const s = model.state();
    if (s.onboardingStatus === 'surveyPending') return fail(409, 'SURVEY_REQUIRED');
    const prev = s.placement;
    if (prev) {
      if (!prev.result && !expired(prev)) {
        return reply(200, {
          attemptId: prev.attemptId,
          orientedLevel: prev.level,
          testedLevel: prev.testedLevel,
          questions: questionDtos(prev),
          deadlineAt: prev.deadlineAt,
          serverTime: new Date(server.now()).toISOString(),
          resumed: true,
        });
      }
      if (!prev.result) grade(prev, []);
      return fail(409, 'PLACEMENT_ALREADY_TAKEN');
    }
    if (s.onboardingStatus === 'done' || !s.orientedLevel || s.orientedLevel === 'A1') return fail(409, 'PLACEMENT_NOT_REQUIRED');
    // Như `PlacementTestService.start`: cấp ra đề có ít từ hơn placement.question_count_min → 503.
    if (server.isScenario(LEVEL_SCENARIOS.placementUnavailable)) {
      return fail(503, 'PLACEMENT_UNAVAILABLE', { details: { testedLevel: levelBelow(s.orientedLevel) } });
    }
    const startedAt = new Date(server.now()).toISOString();
    const attempt: AssessmentAttempt = {
      attemptId: server.nextId('c2000000'),
      level: s.orientedLevel,
      testedLevel: levelBelow(s.orientedLevel),
      fromLevel: s.orientedLevel,
      startedAt,
      deadlineAt: new Date(server.now() + model.deadlineMs('placement')).toISOString(),
      result: null,
    };
    s.placement = attempt;
    model.commit();
    return reply(200, {
      attemptId: attempt.attemptId,
      orientedLevel: attempt.level,
      testedLevel: attempt.testedLevel,
      questions: questionDtos(attempt),
      deadlineAt: attempt.deadlineAt,
      serverTime: startedAt,
      resumed: false,
    });
  });

  server.on('POST /placement-test/{attemptId}/submit', (req) => {
    const a = model.state().placement;
    if (!a || a.attemptId !== req.params.attemptId) return fail(404, 'ATTEMPT_NOT_FOUND');
    const answers = (req.body as { answers?: { questionId: string; answer?: string | null }[] } | undefined)?.answers;
    if (!Array.isArray(answers)) return fail(422, 'VALIDATION_FAILED', { details: [{ field: 'answers', code: 'REQUIRED' }] });
    // Gửi lại sau khi đã chấm trả đúng kết quả cũ.
    return reply(200, a.result ?? grade(a, answers));
  });

  server.on('GET /placement-test/{attemptId}/result', (req) => {
    const a = model.state().placement;
    if (!a || a.attemptId !== req.params.attemptId) return fail(404, 'ATTEMPT_NOT_FOUND');
    if (!a.result && !expired(a)) return fail(409, 'ATTEMPT_IN_PROGRESS');
    return reply(200, a.result ?? grade(a, []));
  });
}
