import { describe, expect, it } from 'vitest';
import { createFakeServer } from '../../../../core/infrastructure/fakeServer';
import { BASE_STAR_TOTAL, BASE_STREAK, learnerStats } from '../../../../core/infrastructure/fakeServer/learnerStats';
import { createApiClient } from '../../../../core/infrastructure/http/createApiClient';
import { createMemoryTokenStore } from '../../../../core/infrastructure/http/tokenStore';
import type { ChallengeSession } from '../../application/types';
import { createApiChallengeRepository } from '../ApiChallengeRepository';
import { CHALLENGE_FIXTURE, CHALLENGE_SCENARIOS, registerChallengeHandlers } from './challengeHandlers';

const ME = '6f1c2a3b-0000-4000-8000-000000000001';
/** Thứ Sáu 18/12/2026 và Chủ nhật 20/12/2026, 10:00 giờ Việt Nam. */
const FRIDAY = Date.parse('2026-12-18T03:00:00Z');
const SUNDAY = Date.parse('2026-12-20T03:00:00Z');

async function setup(now = FRIDAY) {
  const server = createFakeServer({ now: () => now });
  registerChallengeHandlers(server);
  const tokenStore = createMemoryTokenStore();
  const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: server.fetch });
  await tokenStore.set(server.sessions.issue(ME));
  return { server, repo: createApiChallengeRepository(client) };
}

const answers = (s: ChallengeSession, correct = s.items.length) =>
  s.items.map((i, n) => ({ itemId: i.itemId, answer: n < correct ? i.correctAnswer! : 'x', answeredAt: '2026-12-18T03:00:00Z' }));

describe('kịch bản challenge.alreadyCompleted', () => {
  it('nộp phiên → 409 ALREADY_COMPLETED kèm kết quả; kết quả được ghi như khi nộp thành công', async () => {
    const { server, repo } = await setup();
    const s = await repo.getSession('daily');
    server.setScenario(CHALLENGE_SCENARIOS.alreadyCompleted, true);
    await expect(repo.submit(s.sessionId, answers(s, s.items.length - 1))).rejects.toMatchObject({
      status: 409,
      code: 'ALREADY_COMPLETED',
      details: { starsEarned: 4, correctCount: s.items.length - 1, totalCount: s.items.length },
    });
    // Hub hiện "Đã xong" với số sao đã ghi; phiên và sổ sao cùng cập nhật một lần.
    const hub = await repo.getHub();
    expect(hub.challenge).toMatchObject({ status: 'completed', starsEarned: 4 });
    expect(await repo.getSession('daily')).toMatchObject({ status: 'completed', starsEarned: 4, correctCount: s.items.length - 1 });
    expect(learnerStats(server).totals(ME).starTotal).toBe(BASE_STAR_TOTAL + 4);

    // Gửi lại vẫn 409 và không cộng thêm sao.
    await expect(repo.submit(s.sessionId, answers(s))).rejects.toMatchObject({ status: 409, details: { starsEarned: 4 } });
    expect(learnerStats(server).totals(ME).starTotal).toBe(BASE_STAR_TOTAL + 4);

    // Tắt kịch bản: gửi lại trả kết quả đã lưu (K10).
    server.setScenario(CHALLENGE_SCENARIOS.alreadyCompleted, false);
    expect(await repo.submit(s.sessionId, answers(s))).toMatchObject({ starsEarned: 4, alreadyCompleted: true });
  });
});

describe('kịch bản challenge.expired', () => {
  it('nộp phiên → 404 CHALLENGE_NOT_FOUND', async () => {
    const { server, repo } = await setup();
    const s = await repo.getSession('daily');
    server.setScenario(CHALLENGE_SCENARIOS.expired, true);
    await expect(repo.submit(s.sessionId, answers(s))).rejects.toMatchObject({ status: 404, code: 'CHALLENGE_NOT_FOUND' });
  });
});

describe('kịch bản challenge.incomplete', () => {
  it('nộp phiên → 422 CHALLENGE_INCOMPLETE', async () => {
    const { server, repo } = await setup();
    const s = await repo.getSession('daily');
    server.setScenario(CHALLENGE_SCENARIOS.incomplete, true);
    await expect(repo.submit(s.sessionId, answers(s))).rejects.toMatchObject({ status: 422, code: 'CHALLENGE_INCOMPLETE' });
  });
});

describe('server giả Challenge', () => {
  it('fixture đúng cột: nghĩa tiếng Việt, từ loại, IPA', () => {
    for (const v of CHALLENGE_FIXTURE.vocabulary) {
      expect(['noun', 'verb', 'adjective', 'adverb', 'phrase', 'preposition']).toContain(v.partOfSpeech);
      expect(v.ipa).toMatch(/^\/.*\/$/);
      expect(v.meaning).not.toMatch(/^\/|^(noun|verb|adjective|adverb)$/);
    }
  });

  it('Daily: 10–15 câu, thẻ cần củng cố trước, gọi lại trả đúng phiên (BR-5, BR-26)', async () => {
    const { repo } = await setup();
    const first = await repo.getSession('daily');
    expect(first.items.length).toBeGreaterThanOrEqual(10);
    expect(first.items.length).toBeLessThanOrEqual(15);
    expect(first.items.slice(0, 2).map((i) => i.source)).toEqual(['weak', 'weak']);
    expect(first.items.every((i) => i.correctAnswer && i.word)).toBe(true);
    expect((await repo.getSession('daily')).sessionId).toBe(first.sessionId);
  });

  it('nộp: chấm lại, cộng sao và streak một lần; gửi lại trả kết quả đã lưu (K10, BR-23)', async () => {
    const { repo, server } = await setup();
    const s = await repo.getSession('daily');
    const r = await repo.submit(s.sessionId, answers(s, s.items.length - 1));
    expect(r).toMatchObject({ correctCount: s.items.length - 1, starsEarned: 4, maxStars: 5, alreadyCompleted: false, currentStreak: BASE_STREAK + 1 });
    const again = await repo.submit(s.sessionId, answers(s));
    expect(again).toMatchObject({ correctCount: s.items.length - 1, starsEarned: 4, alreadyCompleted: true });
    // API-60: từ cần ôn lại là từ của câu sai (câu cuối), cả khi nộp lại và khi mở lại phiên đã xong.
    const wrong = s.items[s.items.length - 1]!;
    const expected = [{ word: wrong.word!.word, meaning: wrong.word!.meaning }];
    expect(r.reviewWords).toEqual(expected);
    expect(again.reviewWords).toEqual(expected);
    expect((await repo.getSession('daily')).reviewWords).toEqual(expected);
    expect(learnerStats(server).totals(ME).starTotal).toBe(BASE_STAR_TOTAL + 4);
    const hub = await repo.getHub();
    expect(hub.challenge).toMatchObject({ status: 'completed', starsEarned: 4 });
    expect(hub.dueReviewCount).toBe(0);
  });

  it('ngày thường gọi Weekly → WEEKLY_NOT_TODAY; Chủ nhật gọi Daily → WEEKLY_TODAY; đúng 100% được 6 sao (BR-17)', async () => {
    const friday = await setup();
    await expect(friday.repo.getSession('weekly')).rejects.toMatchObject({ code: 'WEEKLY_NOT_TODAY' });
    expect((await friday.repo.getHub()).challenge).toMatchObject({ type: 'daily', nextWeeklyDate: '2026-12-20' });

    const sunday = await setup(SUNDAY);
    await expect(sunday.repo.getSession('daily')).rejects.toMatchObject({ code: 'WEEKLY_TODAY' });
    const weekly = await sunday.repo.getSession('weekly');
    expect(weekly.items.length).toBeGreaterThanOrEqual(25);
    expect(weekly.items.length).toBeLessThanOrEqual(40);
    expect(await sunday.repo.submit(weekly.sessionId, answers(weekly))).toMatchObject({ starsEarned: 6, maxStars: 6 });
  });

  it('kịch bản: không nội dung, không có thẻ đến hạn', async () => {
    const { repo, server } = await setup();
    server.setScenario(CHALLENGE_SCENARIOS.noContent, true);
    await expect(repo.getSession('daily')).rejects.toMatchObject({ code: 'NO_CHALLENGE_CONTENT' });
    server.setScenario(CHALLENGE_SCENARIOS.noContent, false);
    server.setScenario(CHALLENGE_SCENARIOS.noDueCards, true);
    const s = await repo.getSession('daily');
    expect(s.items.every((i) => i.source === 'new_vocab')).toBe(true);
  });

  it('đúng hết: reviewWords rỗng; phiên chưa xong không có reviewWords', async () => {
    const { repo } = await setup();
    const s = await repo.getSession('daily');
    expect(s.reviewWords).toBeUndefined();
    expect((await repo.submit(s.sessionId, answers(s))).reviewWords).toEqual([]);
  });

  it('số câu trên Hub trước khi mở bằng số câu của phiên', async () => {
    const { repo } = await setup(SUNDAY);
    const { challenge } = await repo.getHub();
    expect((await repo.getSession('weekly')).totalCount).toBe(challenge.questionCount);
  });
});

describe('cỡ bài theo mục tiêu phút học (API-88)', () => {
  it('sizeOf của learner giả quyết định số câu Daily', async () => {
    const server = createFakeServer({ now: () => FRIDAY });
    registerChallengeHandlers(server, { sizeOf: (type) => (type === 'daily' ? 15 : 35) });
    const tokenStore = createMemoryTokenStore();
    const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: server.fetch });
    await tokenStore.set(server.sessions.issue(ME));
    const s = await createApiChallengeRepository(client).getSession('daily');
    expect(s.totalCount).toBe(15);
    expect(s.items).toHaveLength(15);
  });
});
