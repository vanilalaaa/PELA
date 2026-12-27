import { describe, expect, it } from 'vitest';
import homeFixture from '@pela/fixtures/mock/home.json';
import { challengeCard, dayPart, overallPercent, overallProgress, parseHomeSummary, percent, visibleSkills, withLocalProgress, type LocalChallengeProgress } from './homeUseCases';
import type { HomeSummary } from './types';

const base = homeFixture as HomeSummary;
const withChallenge = (c: Partial<NonNullable<HomeSummary['challenge']>>, due = base.dueReviewCount): HomeSummary => ({
  ...base,
  dueReviewCount: due,
  challenge: { ...base.challenge!, ...c },
});

describe('home.percent', () => {
  it('làm tròn, chặn 0–100, tổng 0 → 0', () => {
    expect(percent({ done: 1, total: 3 })).toBe(33);
    expect(percent({ done: 2, total: 3 })).toBe(67);
    expect(percent({ done: 5, total: 4 })).toBe(100);
    expect(percent({ done: -1, total: 4 })).toBe(0);
    expect(percent({ done: 0, total: 0 })).toBe(0);
  });
});

describe('home.visibleSkills (SRS 4.2.3)', () => {
  it('ẩn kỹ năng chưa có nội dung ở cấp, giữ thứ tự Từ vựng · Nghe · Viết', () => {
    const s: HomeSummary = { ...base, skills: { writing: { done: 1, total: 2 }, listening: { done: 0, total: 0 }, vocabulary: { done: 4, total: 5 } } };
    expect(visibleSkills(s)).toEqual([
      { key: 'vocabulary', percent: 80 },
      { key: 'writing', percent: 50 },
    ]);
    expect(visibleSkills({ ...base, skills: {} })).toEqual([]);
  });
});

describe('home.overallPercent (SRS 4.2.3, API-79)', () => {
  it('đọc overall server trả, làm tròn như các kỹ năng', () => {
    expect(overallPercent({ overall: { done: 1, total: 3 } })).toBe(33);
    expect(overallPercent({ overall: { done: 2, total: 3 } })).toBe(67);
    expect(overallPercent({ overall: { done: 0, total: 4 } })).toBe(0);
    expect(overallPercent(base)).toBe(33);
  });
  it('null hoặc tổng 0 → null (ẩn vòng tiến độ)', () => {
    expect(overallPercent({ overall: null })).toBeNull();
    expect(overallPercent({ overall: { done: 0, total: 0 } })).toBeNull();
  });
});

describe('home.overallProgress: tiêu đề Lộ trình (SRS 4.2.3, D2)', () => {
  const topic = (status: string) => ({ status });
  it('Topic completed ÷ Topic của cấp hiện tại', () => {
    expect(overallProgress({ cefrLevel: 'A2' }, { cefrLevel: 'A2', topics: [topic('completed'), topic('in_progress'), topic('locked')] })).toEqual({ done: 1, total: 3 });
    expect(overallProgress({ cefrLevel: 'A2' }, { cefrLevel: 'A2', topics: [topic('completed'), topic('completed')] })).toEqual({ done: 2, total: 2 });
  });
  it('cấp mới (chưa xong Topic nào) → 0/n', () => {
    expect(overallProgress({ cefrLevel: 'B1' }, { cefrLevel: 'B1', topics: [topic('available'), topic('locked')] })).toEqual({ done: 0, total: 2 });
  });
  it('0 Topic, chưa có Lộ trình hoặc Lộ trình của cấp khác (vừa đổi cấp) → null', () => {
    expect(overallProgress({ cefrLevel: 'A2' }, { cefrLevel: 'A2', topics: [] })).toBeNull();
    expect(overallProgress({ cefrLevel: 'A2' }, null)).toBeNull();
    expect(overallProgress({ cefrLevel: 'B1' }, { cefrLevel: 'A2', topics: [topic('completed')] })).toBeNull();
  });
});

describe('home.challengeCard (GAP-9, FLOW-2, FLOW-15)', () => {
  it('chưa làm: số câu và số thẻ đến hạn từ dữ liệu, tối đa sao từ server', () => {
    expect(challengeCard(withChallenge({ status: 'not_started' }, 6))).toEqual({ state: 'start', type: 'daily', questionCount: 10, dueCount: 6, maxStars: 5 });
    // Thẻ đến hạn nhiều hơn số câu: chỉ nhắc tối đa số câu.
    expect(challengeCard(withChallenge({ status: 'not_started' }, 40))).toMatchObject({ dueCount: 10 });
  });
  it('làm dở: số câu còn lại và tiến độ', () => {
    expect(challengeCard(withChallenge({ status: 'in_progress', answeredCount: 4 }))).toEqual({ state: 'resume', type: 'daily', remaining: 6, progress: 0.4, maxStars: 5 });
  });
  it('in_progress nhưng chưa trả lời câu nào → như chưa làm', () => {
    expect(challengeCard(withChallenge({ status: 'in_progress', answeredCount: 0 }))).toMatchObject({ state: 'start' });
  });
  it('đã xong hôm nay: số sao server trả', () => {
    expect(challengeCard(withChallenge({ status: 'completed', starsEarned: 4 }))).toEqual({ state: 'done', type: 'daily', starsEarned: 4, maxStars: 5 });
  });
  it('Chủ nhật: Weekly, tối đa 6 sao', () => {
    expect(challengeCard(withChallenge({ type: 'weekly', questionCount: 20, maxStars: 6 }, 0))).toEqual({ state: 'start', type: 'weekly', questionCount: 20, dueCount: 0, maxStars: 6 });
  });
});

describe('home.dayPart', () => {
  it.each([[4, 'evening'], [5, 'morning'], [11, 'morning'], [12, 'afternoon'], [17, 'afternoon'], [18, 'evening'], [23, 'evening']] as const)(
    '%i giờ → %s',
    (h, part) => expect(dayPart(h)).toBe(part),
  );
});

describe('home.parseHomeSummary', () => {
  it('nhận fixture, từ chối dữ liệu hỏng', () => {
    expect(parseHomeSummary(base)).toEqual(base);
    expect(parseHomeSummary({ cefrLevel: 'B1' })).toBeNull();
    expect(parseHomeSummary(null)).toBeNull();
  });
  it('ảnh chụp cũ (lưu trước API-79, không có overall) vẫn đọc được, overall = null nên Home ẩn vòng tiến độ', () => {
    const { overall: _drop, ...old } = base;
    const parsed = parseHomeSummary(old);
    expect(parsed).toEqual({ ...base, overall: null });
    expect(overallPercent(parsed!)).toBeNull();
    expect(parseHomeSummary({ ...base, overall: { done: 'x' } })?.overall).toBeNull();
  });
});

describe('thẻ Thử thách với tiến độ trên máy (GAP-152)', () => {
  const today = '2026-12-27';
  const server = (c: Partial<NonNullable<HomeSummary['challenge']>> = {}) =>
    withChallenge({ type: 'weekly', date: today, sessionId: null, status: 'not_started', questionCount: 30, answeredCount: 0, starsEarned: null, maxStars: 6, ...c });
  const local = (over: Partial<LocalChallengeProgress> = {}): LocalChallengeProgress => ({
    sessionId: 's1',
    type: 'weekly',
    date: today,
    answered: 3,
    total: 30,
    queued: false,
    ...over,
  });
  const card = (s: HomeSummary, l: LocalChallengeProgress | null) => challengeCard({ ...s, challenge: withLocalProgress(s.challenge, l, today) });

  it('chưa làm: "Ôn N câu" như cũ', () => {
    expect(card(server(), null)).toMatchObject({ state: 'start', questionCount: 30 });
  });

  it('làm dở offline, server chưa có phiên: "Còn 27 câu", thanh tiến độ 3/30', () => {
    expect(card(server(), local())).toEqual({ state: 'resume', type: 'weekly', remaining: 27, progress: 0.1, maxStars: 6 });
  });

  it('làm dở, có mạng lại: server đã có cùng phiên nhưng chưa biết tiến độ thì vẫn hiện tiến độ trên máy', () => {
    expect(card(server({ sessionId: 's1', status: 'in_progress' }), local())).toMatchObject({ state: 'resume', remaining: 27 });
  });

  it('làm xong: hiện đã hoàn thành như server trả', () => {
    expect(card(server({ sessionId: 's1', status: 'completed', starsEarned: 6, answeredCount: 30 }), local())).toEqual({
      state: 'done',
      type: 'weekly',
      starsEarned: 6,
      maxStars: 6,
    });
  });

  it('làm xong khi offline, bài chờ gửi: đã hoàn thành, sao chờ đồng bộ (không quay về "Ôn N câu")', () => {
    const queued = local({ answered: 30, queued: true });
    expect(card(server(), queued)).toEqual({ state: 'queued', type: 'weekly', maxStars: 6 });
    expect(card(server({ sessionId: 's1', status: 'in_progress', answeredCount: 30 }), queued)).toEqual({ state: 'queued', type: 'weekly', maxStars: 6 });
  });

  it('bài chờ gửi đã được chấm: thẻ theo server (đã hoàn thành kèm sao)', () => {
    expect(card(server({ sessionId: 's1', status: 'completed', starsEarned: 4, answeredCount: 30 }), local({ answered: 30, queued: true }))).toMatchObject({
      state: 'done',
      starsEarned: 4,
    });
  });

  it('bài chờ gửi của hôm qua hoặc phiên khác: không đổi thẻ hôm nay', () => {
    expect(card(server(), local({ answered: 30, queued: true, date: '2026-12-26' }))).toMatchObject({ state: 'start' });
    expect(card(server({ sessionId: 's2' }), local({ answered: 30, queued: true }))).toMatchObject({ state: 'start' });
  });

  it('phiên hôm qua còn sót trên máy: không làm sai tiến độ hôm nay', () => {
    expect(card(server(), local({ date: '2026-12-26' }))).toMatchObject({ state: 'start' });
    expect(card(server({ date: '2026-12-26' }), local())).toMatchObject({ state: 'start' });
  });

  it('phiên khác loại hoặc khác sessionId với server: giữ số server', () => {
    expect(card(server(), local({ type: 'daily' }))).toMatchObject({ state: 'start' });
    expect(card(server({ sessionId: 's2', status: 'in_progress', answeredCount: 1 }), local())).toMatchObject({ state: 'resume', remaining: 29 });
  });

  it('server đã biết nhiều câu hơn: giữ số server', () => {
    expect(card(server({ sessionId: 's1', status: 'in_progress', answeredCount: 5 }), local())).toMatchObject({ state: 'resume', remaining: 25 });
  });

  it('ảnh chụp cũ không có ngày và sessionId vẫn nhận tiến độ trên máy', () => {
    const old = server();
    const { date: _d, sessionId: _s, ...rest } = old.challenge!;
    expect(card({ ...old, challenge: rest }, local())).toMatchObject({ state: 'resume', remaining: 27 });
  });
});
