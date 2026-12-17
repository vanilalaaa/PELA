import { describe, expect, it } from 'vitest';
import { EMPTY_SCENARIO, createFakeServer } from '../../../../core/infrastructure/fakeServer';
import { createApiClient } from '../../../../core/infrastructure/http/createApiClient';
import { createMemoryTokenStore } from '../../../../core/infrastructure/http/tokenStore';
import { createMemoryKeyValueStore } from '../../../../core/infrastructure/storage/keyValueStore';
import type { ListeningSubmitInput } from '../../application/types';
import { createApiListeningRepository } from '../ApiListeningRepository';
import { BASE_STAR_TOTAL, learnerStats } from '../../../../core/infrastructure/fakeServer/learnerStats';
import { LISTENING_FIXTURE, LISTENING_SCENARIOS, registerListeningHandlers } from './listeningHandlers';

const ME = 'de5e0000-0000-4000-8000-000000000001';
const OTHER = 'de5e0000-0000-4000-8000-000000000002';
const TRAVEL = 'c1100000-0000-4000-8000-000000000001';
const WORK = 'c1100000-0000-4000-8000-000000000002';
const S1 = '5e550000-0000-4000-8000-000000000001';
const S2 = '5e550000-0000-4000-8000-000000000002';

async function setup(userId = ME) {
  const server = createFakeServer({ store: createMemoryKeyValueStore(), now: () => Date.parse('2026-12-10T01:00:00Z') });
  registerListeningHandlers(server);
  const tokenStore = createMemoryTokenStore();
  const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: server.fetch });
  await tokenStore.set(server.sessions.issue(userId));
  return { server, repo: createApiListeningRepository(client), issue: (id: string) => server.sessions.issue(id), tokenStore };
}

/** Đáp án đúng của bài, trừ `wrong` câu đầu (chọn A cho câu sai nếu đáp án đúng khác A, ngược lại B). */
function answersFor(clipId: string, wrong = 0): ListeningSubmitInput['answers'] {
  const clip = LISTENING_FIXTURE.clips.find((c) => c.clipId === clipId)!;
  return clip.questions.map((q, i) => ({
    questionId: q.questionId,
    selectedAnswer: (i < wrong ? (q.answer === 'A' ? 'B' : 'A') : q.answer) as 'A' | 'B' | 'C' | 'D',
  }));
}

describe('server giả Listening', () => {
  it('chủ đề theo cấp: mỗi cấp chỉ có topic của mình, kèm tiến độ tạm (API-57)', async () => {
    const { repo } = await setup();
    expect(await repo.listTopics('A2')).toEqual([{ topic: 'Travel', clipCount: 1, completedCount: 0, bestStars: null }]);
    expect((await repo.listTopics('B1')).map((t) => t.topic)).toEqual(['Work']);
    expect(await repo.listTopics('C2')).toEqual([]);
  });

  it('tổng sao đã chấm: cộng vào sổ chung của đúng người gọi, còn nguyên sau khi mở lại app', async () => {
    const store = createMemoryKeyValueStore();
    const first = createFakeServer({ store });
    registerListeningHandlers(first);
    const tokenStore = createMemoryTokenStore();
    const { client } = createApiClient({ baseUrl: first.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: first.fetch });
    await tokenStore.set(first.sessions.issue(ME));
    const repo = createApiListeningRepository(client);
    expect(learnerStats(first).totals(ME).starTotal).toBe(BASE_STAR_TOTAL);
    await repo.submit({ sessionId: S1, clipId: TRAVEL, answers: answersFor(TRAVEL) });

    const reopened = createFakeServer({ store });
    await reopened.load();
    expect(learnerStats(reopened).totals(ME).starTotal).toBe(BASE_STAR_TOTAL + 5);
    expect(learnerStats(reopened).totals(OTHER).starTotal).toBe(BASE_STAR_TOTAL);
  });

  it('kịch bản empty: không có chủ đề và không có bài', async () => {
    const { repo, server } = await setup();
    server.setScenario(EMPTY_SCENARIO, true);
    expect(await repo.listTopics('A2')).toEqual([]);
    expect(await repo.listClips('Travel', 'A2')).toEqual([]);
  });

  it('danh sách bài đúng thứ tự Admin, không lộ câu hỏi; level sai thì 422', async () => {
    const { repo } = await setup();
    const clips = await repo.listClips('Travel', 'A2');
    expect(clips).toEqual([{ clipId: TRAVEL, title: 'At the check-in desk', orderIndex: 1, durationSec: 1, questionCount: 6, bestStars: null }]);
    expect(clips[0]).not.toHaveProperty('questions');
    await expect(repo.listClips('Travel', 'Z9' as never)).rejects.toMatchObject({ status: 422 });
  });

  it('chi tiết bài có đủ ba dạng câu, đáp án, giải thích và lời thoại (API-57 tạm)', async () => {
    const { repo } = await setup();
    const clip = await repo.getClip(TRAVEL);
    expect(clip.questions.map((q) => q.type)).toEqual(['dialogue_question', 'dialogue_question', 'dialogue_question', 'choose_heard', 'fill_blank', 'dialogue_question']);
    expect(clip.questions.every((q) => q.options.length === 4 && q.correctAnswer && q.explanation)).toBe(true);
    expect(clip.questions.every((q) => typeof q.evidenceLine === 'number' && q.evidenceLine < (clip.transcript?.length ?? 0))).toBe(true);
    expect(clip.transcript.length).toBeGreaterThan(0);
    expect(clip.transcript.every((l) => l.speaker && l.en && l.vi)).toBe(true);
    expect(clip.audioUrl).toBe('mock://audio/uncle');
  });

  it('bài không có thì 404 CLIP_NOT_FOUND; audioPending cũng 404; audioFailed đổi URL', async () => {
    const { repo, server } = await setup();
    await expect(repo.getClip('c1100000-0000-4000-8000-0000000000ff')).rejects.toMatchObject({ status: 404, code: 'CLIP_NOT_FOUND' });
    server.setScenario(LISTENING_SCENARIOS.audioPending, true);
    await expect(repo.getClip(TRAVEL)).rejects.toMatchObject({ status: 404, code: 'CLIP_NOT_FOUND' });
    server.setScenario(LISTENING_SCENARIOS.audioPending, false);
    server.setScenario(LISTENING_SCENARIOS.audioFailed, true);
    expect((await repo.getClip(TRAVEL)).audioUrl).toBe('mock://audio/missing');
  });

  it('nộp đúng hết: 5 sao, transcript có bản dịch, giải thích từng câu', async () => {
    const { repo } = await setup();
    const r = await repo.submit({ sessionId: S1, clipId: TRAVEL, answers: answersFor(TRAVEL) });
    expect(r).toMatchObject({ correctCount: 6, totalQuestions: 6, stars: 5, previousBest: 0, starsAdded: 5 });
    expect(r.results.every((x) => x.correct && x.explanation)).toBe(true);
    expect(r.transcript[0]).toMatchObject({ speaker: 'Agent', en: expect.any(String), vi: expect.any(String) });
  });

  it('sao theo BR-16: 3/5 đúng (60%) được 3 sao, 1/5 (20%) được 1 sao', async () => {
    const { repo } = await setup();
    expect((await repo.submit({ sessionId: S1, clipId: TRAVEL, answers: answersFor(TRAVEL, 2) })).stars).toBe(3);
    const { repo: repo2 } = await setup(OTHER);
    expect((await repo2.submit({ sessionId: S1, clipId: TRAVEL, answers: answersFor(TRAVEL, 4) })).stars).toBe(1);
  });

  it('làm lại chỉ cộng phần tăng (BR-36); bestStars lên danh sách', async () => {
    const { repo } = await setup();
    const first = await repo.submit({ sessionId: S1, clipId: TRAVEL, answers: answersFor(TRAVEL, 2) });
    expect(first).toMatchObject({ stars: 3, previousBest: 0, starsAdded: 3 });
    const second = await repo.submit({ sessionId: S2, clipId: TRAVEL, answers: answersFor(TRAVEL) });
    expect(second).toMatchObject({ stars: 5, previousBest: 3, starsAdded: 2 });
    const third = await repo.submit({ sessionId: '5e550000-0000-4000-8000-000000000003', clipId: TRAVEL, answers: answersFor(TRAVEL, 3) });
    expect(third).toMatchObject({ previousBest: 5, starsAdded: 0 });
    expect((await repo.listClips('Travel', 'A2'))[0]!.bestStars).toBe(5);
    expect((await repo.listTopics('A2'))[0]).toMatchObject({ completedCount: 1, bestStars: 5 });
  });

  it('gửi lại cùng sessionId trả đúng kết quả cũ, không cộng sao lần hai', async () => {
    const { repo } = await setup();
    const a = await repo.submit({ sessionId: S1, clipId: TRAVEL, answers: answersFor(TRAVEL) });
    const b = await repo.submit({ sessionId: S1, clipId: TRAVEL, answers: answersFor(TRAVEL) });
    expect(b).toEqual(a);
    expect((await repo.listClips('Travel', 'A2'))[0]!.bestStars).toBe(5);
  });

  it('cùng sessionId nhưng đáp án khác thì 409 SESSION_ID_CONFLICT', async () => {
    const { repo } = await setup();
    await repo.submit({ sessionId: S1, clipId: TRAVEL, answers: answersFor(TRAVEL) });
    await expect(repo.submit({ sessionId: S1, clipId: TRAVEL, answers: answersFor(TRAVEL, 1) })).rejects.toMatchObject({ status: 409, code: 'SESSION_ID_CONFLICT' });
  });

  it('thiếu câu, trùng câu hoặc đáp án ngoài A-D thì 422', async () => {
    const { repo } = await setup();
    const all = answersFor(TRAVEL);
    await expect(repo.submit({ sessionId: S1, clipId: TRAVEL, answers: all.slice(1) })).rejects.toMatchObject({ status: 422, code: 'ANSWERS_MISMATCH' });
    await expect(repo.submit({ sessionId: S1, clipId: TRAVEL, answers: [...all.slice(1), all[1]!] })).rejects.toMatchObject({ code: 'ANSWERS_MISMATCH' });
    await expect(repo.submit({ sessionId: S1, clipId: TRAVEL, answers: [{ ...all[0]!, selectedAnswer: 'E' as never }, ...all.slice(1)] })).rejects.toMatchObject({ code: 'INVALID_ANSWER' });
  });

  it('kịch bản submitFailed: 503 và không ghi sao; tắt đi thì nộp lại được', async () => {
    const { repo, server } = await setup();
    server.setScenario(LISTENING_SCENARIOS.submitFailed, true);
    await expect(repo.submit({ sessionId: S1, clipId: TRAVEL, answers: answersFor(TRAVEL) })).rejects.toMatchObject({ status: 503 });
    server.setScenario(LISTENING_SCENARIOS.submitFailed, false);
    expect(await repo.submit({ sessionId: S1, clipId: WORK, answers: answersFor(WORK) })).toMatchObject({ starsAdded: 5 });
  });

  it('kịch bản bestStars: bài chưa làm coi như đã có 4 sao, làm lại 5 sao chỉ cộng 1', async () => {
    const { repo, server } = await setup();
    server.setScenario(LISTENING_SCENARIOS.bestStars, true);
    expect((await repo.listClips('Travel', 'A2'))[0]!.bestStars).toBe(4);
    expect(await repo.submit({ sessionId: S1, clipId: TRAVEL, answers: answersFor(TRAVEL) })).toMatchObject({ previousBest: 4, starsAdded: 1 });
  });

  it('sao của người này không lộ sang người khác', async () => {
    const { repo, server, tokenStore } = await setup();
    await repo.submit({ sessionId: S1, clipId: TRAVEL, answers: answersFor(TRAVEL) });
    await tokenStore.set(server.sessions.issue(OTHER));
    expect((await repo.listClips('Travel', 'A2'))[0]!.bestStars).toBeNull();
  });
});
