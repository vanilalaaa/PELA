import { describe, expect, it } from 'vitest';
import { createFakeServer } from '../../../core/infrastructure/fakeServer';
import { learningModel } from '../../../core/infrastructure/fakeServer/learningModel';
import { LEVEL_SCENARIOS, defineLevelScenarios, fallbackLevel, levelModel } from '../../../core/infrastructure/fakeServer/levelModel';
import { createApiClient } from '../../../core/infrastructure/http/createApiClient';
import { createMemoryTokenStore } from '../../../core/infrastructure/http/tokenStore';
import { registerAuthHandlers } from '../../auth/infrastructure/mock/authHandlers';
import { createApiOnboardingRepository } from '../../onboarding/infrastructure/ApiOnboardingRepository';
import { registerOnboardingHandlers } from '../../onboarding/infrastructure/mock/onboardingHandlers';
import type { SurveyAnswers } from '../../onboarding/application/types';
import { createApiPlacementRepository } from './ApiPlacementRepository';
import { registerPlacementHandlers } from './mock/placementHandlers';

const ME = 'de5e0000-0000-4000-8000-000000000001';
const NOW = Date.parse('2026-12-18T03:00:00Z');
const answers = (level: SurveyAnswers['selfAssessedLevel']): SurveyAnswers => ({ occupation: 'working', learningGoals: ['work'], interests: [], dailyGoalMinutes: 20, selfAssessedLevel: level });

async function setup(level: SurveyAnswers['selfAssessedLevel'] = 'B2') {
  let now = NOW;
  const server = createFakeServer({ now: () => now });
  const learning = learningModel(server);
  const levels = levelModel(server, learning);
  defineLevelScenarios(server);
  registerAuthHandlers(server, { learnerState: () => levels.me() });
  registerOnboardingHandlers(server, levels);
  registerPlacementHandlers(server, levels);
  const tokenStore = createMemoryTokenStore();
  const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: server.fetch });
  await tokenStore.set(server.sessions.issue(ME));
  const onboarding = createApiOnboardingRepository(client);
  if (level) await onboarding.submitSurvey(answers(level));
  return { server, levels, learning, onboarding, repo: createApiPlacementRepository(client), advance: (ms: number) => (now += ms) };
}

describe('placement.fallback_tiers (V16): so theo cận dưới, không làm tròn', () => {
  it.each([
    ['A2', 5, 10, 'A1'], ['B1', 7, 10, 'A1'], ['B2', 3, 10, 'A1'], ['B2', 4, 10, 'A2'], ['C1', 2, 10, 'A1'], ['C1', 3, 10, 'A2'],
    ['C1', 5, 10, 'A2'], ['C1', 6, 10, 'B1'], ['C2', 1, 10, 'A1'], ['C2', 2, 10, 'A2'], ['C2', 4, 10, 'B1'], ['C2', 6, 10, 'B2'],
    // 8/15 = 53,3% chưa tới 54% của C1 → vẫn A2.
    ['C1', 8, 15, 'A2'],
  ] as const)('định hướng %s, đúng %i/%i → %s', (oriented, correct, total, placed) => {
    expect(fallbackLevel(oriented, correct, total)).toBe(placed);
  });
});

describe('ApiPlacementRepository (server giả, BR-19)', () => {
  it('đề thấp hơn cấp định hướng một bậc, 10–15 câu, không lộ đáp án, hạn theo deadlineAt', async () => {
    const { repo } = await setup('B2');
    const a = await repo.start();
    expect(a).toMatchObject({ orientedLevel: 'B2', testedLevel: 'B1' });
    expect(a.questions.length).toBeGreaterThanOrEqual(10);
    expect(a.questions.length).toBeLessThanOrEqual(15);
    expect(JSON.stringify(a)).not.toMatch(/correct/i);
    expect(Date.parse(a.deadline) - Date.parse(a.serverTime)).toBe(60 * 60_000);
    expect(a.questions.every((q) => (q.kind === 'fill_blank' ? q.text.includes('___') : true))).toBe(true);
  });

  it('một lượt: start lần hai khi còn hạn trả lại cùng đề (resumed); nộp xong thì start → 409 PLACEMENT_ALREADY_TAKEN', async () => {
    const { repo } = await setup('B2');
    const a = await repo.start();
    const again = await repo.start();
    expect(again.attemptId).toBe(a.attemptId);
    expect(again.questions.map((q) => q.questionId)).toEqual(a.questions.map((q) => q.questionId));
    await repo.submit(a.attemptId, []);
    await expect(repo.start()).rejects.toMatchObject({ status: 409, code: 'PLACEMENT_ALREADY_TAKEN' });
  });

  it('409 SURVEY_REQUIRED trước khảo sát; PLACEMENT_NOT_REQUIRED khi định hướng A1', async () => {
    const a = await setup(null);
    await expect(a.repo.start()).rejects.toMatchObject({ status: 409, code: 'SURVEY_REQUIRED' });
    await a.onboarding.submitSurvey(answers(null));
    await expect(a.repo.start()).rejects.toMatchObject({ status: 409, code: 'PLACEMENT_NOT_REQUIRED' });
  });

  it('chấm lại từ đáp án thô: đúng hết → đạt, giữ cấp định hướng, /me thành done', async () => {
    const { repo, levels, onboarding } = await setup('B2');
    const a = await repo.start();
    const items = levels.questions('placement', levels.state().placement!);
    const r = await repo.submit(a.attemptId, items.map((q) => ({ questionId: q.questionId, answer: q.correctAnswer })));
    expect(r).toMatchObject({ passed: true, score: 100, placedLevel: 'B2', correctCount: a.questions.length, totalQuestions: a.questions.length });
    expect(await onboarding.getStatus()).toEqual({ onboardingStatus: 'done', orientedLevel: 'B2', cefrLevel: 'B2' });
  });

  it('trượt xếp theo bảng dự phòng; gửi lại trả đúng kết quả cũ', async () => {
    const { repo } = await setup('C1');
    const a = await repo.start();
    const r = await repo.submit(a.attemptId, []);
    expect(r).toMatchObject({ passed: false, score: 0, placedLevel: 'A1' });
    expect(await repo.submit(a.attemptId, [{ questionId: a.questions[0]!.questionId, answer: 'x' }])).toEqual(r);
  });

  it('nộp sau hạn vẫn chấm và xếp cấp; mã lượt lạ → 404', async () => {
    const { repo, advance } = await setup('B2');
    const a = await repo.start();
    advance(61 * 60_000);
    await expect(repo.submit(a.attemptId, [])).resolves.toMatchObject({ placedLevel: 'A1' });
    await expect(repo.submit('de5e0000-0000-4000-8000-0000000000aa', [])).rejects.toMatchObject({ status: 404, code: 'ATTEMPT_NOT_FOUND' });
  });

  it('bỏ dở quá hạn: start lại → 409 ALREADY_TAKEN và đã xếp cấp (done)', async () => {
    const { repo, onboarding, advance } = await setup('B2');
    await repo.start();
    advance(61 * 60_000);
    await expect(repo.start()).rejects.toMatchObject({ code: 'PLACEMENT_ALREADY_TAKEN' });
    expect((await onboarding.getStatus()).onboardingStatus).toBe('done');
  });

  it('kịch bản placement.pass, placement.fail, placement.shortDeadline', async () => {
    const pass = await setup('C1');
    pass.server.setScenario(LEVEL_SCENARIOS.placementPass, true);
    const a = await pass.repo.start();
    expect(await pass.repo.submit(a.attemptId, [])).toMatchObject({ passed: true, placedLevel: 'C1' });
    const fail = await setup('C1');
    fail.server.setScenario(LEVEL_SCENARIOS.placementFail, true);
    const b = await fail.repo.start();
    expect(await fail.repo.submit(b.attemptId, [])).toMatchObject({ passed: false });
    const short = await setup('B2');
    short.server.setScenario(LEVEL_SCENARIOS.placementShortDeadline, true);
    const c = await short.repo.start();
    expect(Date.parse(c.deadline) - Date.parse(c.serverTime)).toBe(75_000);
  });

  it('đề tất định theo id lượt: cùng đề khi sinh lại; cấp ra đề cao hơn seed dùng nội dung cấp gần nhất', async () => {
    const { levels } = await setup('C1');
    const attempt = { attemptId: 'c2000000-0000-4000-8000-000000000001', level: 'C1', testedLevel: 'B2', fromLevel: 'C1', startedAt: '', deadlineAt: '', result: null } as const;
    const a = levels.questions('placement', { ...attempt });
    expect(a.length).toBeGreaterThanOrEqual(10);
    expect(levels.questions('placement', { ...attempt }).map((q) => q.questionId)).toEqual(a.map((q) => q.questionId));
  });
});

describe('kịch bản placement.unavailable', () => {
  it('503 PLACEMENT_UNAVAILABLE kèm details.testedLevel như backend; không tạo lượt', async () => {
    const { repo, server } = await setup('B2');
    server.setScenario(LEVEL_SCENARIOS.placementUnavailable, true);
    await expect(repo.start()).rejects.toMatchObject({ status: 503, code: 'PLACEMENT_UNAVAILABLE', details: { testedLevel: 'B1' } });
    server.setScenario(LEVEL_SCENARIOS.placementUnavailable, false);
    await expect(repo.start()).resolves.toBeTruthy();
  });
});
