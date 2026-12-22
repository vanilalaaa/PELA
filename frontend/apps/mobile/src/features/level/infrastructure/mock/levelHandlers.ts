import { fail, reply, type FakeServer } from '../../../../core/infrastructure/fakeServer';
import {
  DAY,
  LEVEL_SCENARIOS,
  LEVEL_SETTINGS,
  type AssessmentAttempt,
  type LevelModel,
} from '../../../../core/infrastructure/fakeServer/levelModel';
import { LEVELS } from '../../../../core/infrastructure/fakeServer/learningModel';
import type { CefrLevel } from '../../../../domain/types';

/**
 * `/level-change/*` và `/level-up-tests/*` của server giả (UC-25, BR-28, AS-12): lên cấp chỉ bằng Level-Up Test (20 câu, 20 phút,
 * đạt ≥ 80%), trượt thì chờ `level_up.cooldown_days_after_fail` ngày; xuống cấp không cần thi. Đề sinh bằng `generateItems` với
 * seed từ id lượt. Lượt quá giờ được đóng khi xem tuỳ chọn (câu chưa làm tính sai); nộp sau giờ → `expired`.
 */

const COOLDOWN_SCENARIO_DAYS = 5;
const isLevel = (v: unknown): v is CefrLevel => typeof v === 'string' && (LEVELS as readonly string[]).includes(v);

export function registerLevelHandlers(server: FakeServer, model: LevelModel): void {
  const questionDtos = (a: AssessmentAttempt) =>
    model.questions('levelUp', a).map((q) => ({
      questionId: q.questionId,
      position: q.position,
      type: q.type as 'mcq' | 'fill_blank',
      prompt: q.prompt,
      options: q.options,
      hint: q.hint,
      answerLength: q.answerLength,
    }));
  const iso = (ms: number) => new Date(ms).toISOString();
  const expired = (a: AssessmentAttempt) => server.now() > Date.parse(a.deadlineAt);

  /** Cấp thấp hơn hoặc cao hơn cấp hiện tại; chưa có cấp thì chưa đổi cấp được. */
  const needsLevel = () => (model.state().cefrLevel ? null : fail(409, 'ONBOARDING_INCOMPLETE'));

  const grade = (a: AssessmentAttempt, answers: { questionId: string; answer?: string | null }[]) => {
    const items = model.questions('levelUp', a);
    const given = new Map(answers.map((x) => [x.questionId, x.answer]));
    const total = items.length;
    let correct = items.filter((q) => given.get(q.questionId) === q.correctAnswer).length;
    if (server.isScenario(LEVEL_SCENARIOS.levelPass)) correct = total;
    else if (server.isScenario(LEVEL_SCENARIOS.levelFail)) correct = Math.floor(total * 0.6);
    const passed = correct * 100 >= LEVEL_SETTINGS.levelUpPassPercent * total;
    const s = model.state();
    const nextAttemptAt = passed ? null : iso(server.now() + LEVEL_SETTINGS.levelUpCooldownDays * DAY);
    if (passed) s.cefrLevel = a.level;
    s.levelUp.nextAttemptAt = nextAttemptAt;
    s.levelUp.current = null;
    a.result = {
      attemptId: a.attemptId,
      status: expired(a) ? 'expired' : 'submitted',
      fromLevel: a.fromLevel,
      targetLevel: a.level,
      score: Math.floor((correct * 100) / total),
      correctCount: correct,
      totalQuestions: total,
      passed,
      cefrLevel: s.cefrLevel!,
      nextAttemptAt,
      submittedAt: iso(server.now()),
    };
    s.levelUp.history.push(a);
    model.commit();
    return a.result;
  };

  const closeExpired = () => {
    const cur = model.state().levelUp.current;
    if (cur && expired(cur)) grade(cur, []);
  };

  const cooldownUntil = () => {
    if (server.isScenario(LEVEL_SCENARIOS.levelCooldown)) return iso(server.now() + COOLDOWN_SCENARIO_DAYS * DAY);
    const at = model.state().levelUp.nextAttemptAt;
    return at && Date.parse(at) > server.now() ? at : null;
  };

  server.on('GET /level-change/options', () => {
    const blocked = needsLevel();
    if (blocked) return blocked;
    closeExpired();
    const s = model.state();
    const current = s.cefrLevel!;
    const cur = s.levelUp.current;
    return reply(200, {
      currentLevel: current,
      levels: LEVELS.map((level) => ({
        level,
        direction: LEVELS.indexOf(level) > LEVELS.indexOf(current) ? ('up' as const) : ('down' as const),
        status: LEVELS.indexOf(level) <= LEVELS.indexOf(current) ? ('completed' as const) : ('unlocked' as const),
      })),
      testConfig: {
        questionCount: LEVEL_SETTINGS.levelUpQuestionCount,
        durationMinutes: LEVEL_SETTINGS.levelUpDurationMinutes,
        passPercent: LEVEL_SETTINGS.levelUpPassPercent,
        cooldownDays: LEVEL_SETTINGS.levelUpCooldownDays,
      },
      nextAttemptAt: cooldownUntil(),
      inProgress: cur ? { attemptId: cur.attemptId, targetLevel: cur.level, deadlineAt: cur.deadlineAt } : undefined,
      serverTime: iso(server.now()),
    });
  });

  server.on('POST /level-change/down', (req) => {
    const blocked = needsLevel();
    if (blocked) return blocked;
    const target = (req.body as { targetLevel?: unknown } | undefined)?.targetLevel;
    if (!isLevel(target)) return fail(422, 'VALIDATION_FAILED', { details: [{ field: 'targetLevel', code: 'INVALID' }] });
    const s = model.state();
    if (LEVELS.indexOf(target) >= LEVELS.indexOf(s.cefrLevel!)) return fail(422, 'INVALID_TARGET_LEVEL');
    s.cefrLevel = target;
    model.commit();
    return reply(200, { cefrLevel: target });
  });

  server.on('POST /level-up-tests', (req) => {
    const blocked = needsLevel();
    if (blocked) return blocked;
    const target = (req.body as { targetLevel?: unknown } | undefined)?.targetLevel;
    if (!isLevel(target)) return fail(422, 'VALIDATION_FAILED', { details: [{ field: 'targetLevel', code: 'INVALID' }] });
    closeExpired();
    const s = model.state();
    const current = s.cefrLevel!;
    if (LEVELS.indexOf(target) <= LEVELS.indexOf(current)) return fail(422, 'INVALID_TARGET_LEVEL');
    const open = s.levelUp.current;
    const body = (a: AssessmentAttempt, resumed: boolean) => ({
      attemptId: a.attemptId,
      fromLevel: a.fromLevel,
      targetLevel: a.level,
      questions: questionDtos(a),
      startedAt: a.startedAt,
      deadlineAt: a.deadlineAt,
      serverTime: iso(server.now()),
      resumed,
    });
    if (open) {
      if (open.level === target) return reply(200, body(open, true));
      return fail(409, 'LEVEL_UP_CONFLICT', { details: { attemptId: open.attemptId, targetLevel: open.level } });
    }
    const wait = cooldownUntil();
    if (wait) return fail(409, 'COOLDOWN_ACTIVE', { details: { nextAttemptAt: wait } });
    const attempt: AssessmentAttempt = {
      attemptId: server.nextId('ac000000'),
      level: target,
      testedLevel: target,
      fromLevel: current,
      startedAt: iso(server.now()),
      deadlineAt: iso(server.now() + model.deadlineMs('levelUp')),
      result: null,
    };
    s.levelUp.current = attempt;
    model.commit();
    return reply(200, body(attempt, false));
  });

  server.on('POST /level-up-tests/{attemptId}/submit', (req) => {
    const s = model.state();
    const id = req.params.attemptId;
    const a = s.levelUp.current?.attemptId === id ? s.levelUp.current : s.levelUp.history.find((h) => h.attemptId === id);
    if (!a) return fail(404, 'ATTEMPT_NOT_FOUND');
    const answers = (req.body as { answers?: { questionId: string; answer?: string | null }[] } | undefined)?.answers;
    if (!Array.isArray(answers)) return fail(422, 'VALIDATION_FAILED', { details: [{ field: 'answers', code: 'REQUIRED' }] });
    return reply(200, a.result ?? grade(a, answers));
  });
}
