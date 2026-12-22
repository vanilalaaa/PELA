import { describe, expect, it } from 'vitest';
import { createFakeServer } from '../../../core/infrastructure/fakeServer';
import { learningModel } from '../../../core/infrastructure/fakeServer/learningModel';
import { LEVEL_SCENARIOS, defineLevelScenarios, levelModel } from '../../../core/infrastructure/fakeServer/levelModel';
import { createApiClient } from '../../../core/infrastructure/http/createApiClient';
import { createMemoryTokenStore } from '../../../core/infrastructure/http/tokenStore';
import { registerAuthHandlers } from '../../auth/infrastructure/mock/authHandlers';
import { createApiOnboardingRepository } from '../../onboarding/infrastructure/ApiOnboardingRepository';
import { registerOnboardingHandlers } from '../../onboarding/infrastructure/mock/onboardingHandlers';
import { createApiLevelRepository } from './ApiLevelRepository';
import { registerLevelHandlers } from './mock/levelHandlers';

const ME = 'de5e0000-0000-4000-8000-000000000001';

async function setup(placed = true) {
  let now = Date.parse('2026-12-18T03:00:00Z');
  const net = { optionsDown: false };
  const server = createFakeServer({ now: () => now });
  const levels = levelModel(server, learningModel(server));
  defineLevelScenarios(server);
  registerAuthHandlers(server, { learnerState: () => levels.me() });
  registerOnboardingHandlers(server, levels);
  registerLevelHandlers(server, levels);
  const tokenStore = createMemoryTokenStore();
  const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: (input, init) => (net.optionsDown && String((input as Request).url ?? input).includes('/level-change/options') ? Promise.reject(new TypeError('Network request failed')) : server.fetch(input, init)) });
  await tokenStore.set(server.sessions.issue(ME));
  if (placed) {
    // Khảo sát ra A1 để có cấp hiện tại A1 (onboarding xong).
    await createApiOnboardingRepository(client).submitSurvey({ occupation: 'working', learningGoals: ['work'], interests: [], dailyGoalMinutes: 20, selfAssessedLevel: null });
    levels.state().cefrLevel = 'A2';
    levels.commit();
  }
  return { net, server, levels, repo: createApiLevelRepository(client), advance: (ms: number) => (now += ms) };
}

describe('ApiLevelRepository (server giả, UC-25, BR-28)', () => {
  it('chưa xếp cấp → 409 ONBOARDING_INCOMPLETE', async () => {
    const { repo } = await setup(false);
    await expect(repo.getOverview()).rejects.toMatchObject({ status: 409, code: 'ONBOARDING_INCOMPLETE' });
  });

  it('tuỳ chọn: cấu hình theo seed (20 câu, 20 phút, 80%, chờ 7 ngày), thấp hơn là xuống, cao hơn là lên', async () => {
    const { repo } = await setup();
    const o = await repo.getOverview();
    expect(o.testConfig).toEqual({ questionCount: 20, durationMinutes: 20, passPercent: 80, retryWaitDays: 7 });
    expect(o.currentLevel).toBe('A2');
    expect(o.options.find((x) => x.cefrLevel === 'A1')?.direction).toBe('down');
    expect(o.options.find((x) => x.cefrLevel === 'B1')?.direction).toBe('up');
    expect(o.options.some((x) => x.cefrLevel === 'A2')).toBe(false);
    expect(o.nextAttemptAt).toBeNull();
  });

  it('đề 20 câu không lộ đáp án; start lần hai trả lại cùng lượt (resumed); cấp không hợp lệ → 422', async () => {
    const { repo } = await setup();
    const t = await repo.startLevelUpTest('B1');
    expect(t).toMatchObject({ fromLevel: 'A2', targetLevel: 'B1' });
    expect(t.questions).toHaveLength(20);
    expect(JSON.stringify(t)).not.toMatch(/correct/i);
    expect((await repo.startLevelUpTest('B1')).attemptId).toBe(t.attemptId);
    expect((await repo.getOverview()).inProgress).toEqual({ attemptId: t.attemptId, targetLevel: 'B1' });
    await expect(repo.startLevelUpTest('B2')).rejects.toMatchObject({ status: 409, code: 'LEVEL_UP_CONFLICT' });
    await expect(repo.startLevelUpTest('A1')).rejects.toMatchObject({ status: 422, code: 'INVALID_TARGET_LEVEL' });
  });

  it('trượt: giữ cấp, chờ 7 ngày, start lại → 409 COOLDOWN_ACTIVE; hết chờ thì thi lại được', async () => {
    const { repo, advance } = await setup();
    const t = await repo.startLevelUpTest('B1');
    const r = await repo.submitLevelUpTest(t.attemptId, []);
    expect(r).toMatchObject({ passed: false, newLevel: 'A2', totalCount: 20, passPercent: 80 });
    expect(r.nextAttemptAt).not.toBeNull();
    await expect(repo.startLevelUpTest('B1')).rejects.toMatchObject({ status: 409, code: 'COOLDOWN_ACTIVE', details: { nextAttemptAt: r.nextAttemptAt } });
    expect((await repo.getOverview()).nextAttemptAt).toBe(r.nextAttemptAt);
    advance(7 * 86_400_000 + 1000);
    await expect(repo.startLevelUpTest('B1')).resolves.toMatchObject({ targetLevel: 'B1' });
  });

  it('đạt: chấm lại từ đáp án thô, lên cấp, không chờ; gửi lại trả kết quả cũ', async () => {
    const { repo, levels } = await setup();
    const t = await repo.startLevelUpTest('B1');
    const items = levels.questions('levelUp', levels.state().levelUp.current!);
    const r = await repo.submitLevelUpTest(t.attemptId, items.map((q) => ({ questionId: q.questionId, answer: q.correctAnswer })));
    expect(r).toMatchObject({ passed: true, score: 100, correctCount: 20, newLevel: 'B1', nextAttemptAt: null });
    expect(await repo.submitLevelUpTest(t.attemptId, [])).toEqual(r);
    expect((await repo.getOverview()).currentLevel).toBe('B1');
  });

  it('xuống cấp: không cần thi, trả cấp mới rồi tải lại tuỳ chọn; lên bằng đường này → 422', async () => {
    const { repo } = await setup();
    expect((await repo.moveDown('A1')).currentLevel).toBe('A1');
    await expect(repo.moveDown('B1')).rejects.toMatchObject({ status: 422, code: 'INVALID_TARGET_LEVEL' });
  });

  it('lượt quá giờ được đóng khi xem tuỳ chọn (tính sai, chờ lại)', async () => {
    const { repo, advance } = await setup();
    await repo.startLevelUpTest('B1');
    advance(21 * 60_000);
    const o = await repo.getOverview();
    expect(o.inProgress).toBeNull();
    expect(o.nextAttemptAt).not.toBeNull();
  });

  it('kịch bản level.cooldown, level.pass, level.fail, level.shortDeadline', async () => {
    const a = await setup();
    a.server.setScenario(LEVEL_SCENARIOS.levelCooldown, true);
    await expect(a.repo.startLevelUpTest('B1')).rejects.toMatchObject({ code: 'COOLDOWN_ACTIVE' });
    const b = await setup();
    b.server.setScenario(LEVEL_SCENARIOS.levelPass, true);
    const t = await b.repo.startLevelUpTest('B1');
    expect(await b.repo.submitLevelUpTest(t.attemptId, [])).toMatchObject({ passed: true, newLevel: 'B1' });
    const c = await setup();
    c.server.setScenario(LEVEL_SCENARIOS.levelFail, true);
    const u = await c.repo.startLevelUpTest('B1');
    expect(await c.repo.submitLevelUpTest(u.attemptId, [])).toMatchObject({ passed: false, score: 60 });
    const d = await setup();
    d.server.setScenario(LEVEL_SCENARIOS.levelShortDeadline, true);
    const v = await d.repo.startLevelUpTest('B1');
    expect(Date.parse(v.deadline) - Date.parse(v.serverTime)).toBe(75_000);
  });

  it('nộp xong mà GET /level-change/options lỗi: vẫn trả kết quả đã chấm với điểm đạt dự phòng 80%, không nhớ giá trị dự phòng', async () => {
    const { repo, net } = await setup();
    const t = await repo.startLevelUpTest('B1');
    net.optionsDown = true;
    const r = await repo.submitLevelUpTest(t.attemptId, []);
    expect(r).toMatchObject({ passed: false, totalCount: 20, passPercent: 80 });
    // Cấu hình đọc được lại thì lần sau dùng giá trị thật.
    net.optionsDown = false;
    await expect(repo.submitLevelUpTest(t.attemptId, [])).resolves.toMatchObject({ passPercent: 80 });
  });
});
