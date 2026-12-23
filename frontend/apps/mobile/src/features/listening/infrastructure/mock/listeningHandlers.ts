import type { Schemas } from '@pela/api-contract';
import listeningFixture from '@pela/fixtures/mock/listening.json';
import type { CefrLevel } from '../../../../domain/types';
import type { ListeningTopicsResponse } from '../listeningMappers';
import { EMPTY_SCENARIO, fail, missingParam, reply, type FakeServer } from '../../../../core/infrastructure/fakeServer';
import { learnerStats } from '../../../../core/infrastructure/fakeServer/learnerStats';

/**
 * Handler của server giả cho /practice/listening/* (Bảng 6.7; hình dạng theo openapi). Sao tính theo BR-16, phần cộng thêm theo
 * BR-36, gửi lại cùng `sessionId` trả đúng kết quả cũ (BR-23). Trường tạm API-57: tiến độ topic; đáp án, giải thích, câu căn cứ
 * và lời thoại trong chi tiết bài.
 */

interface FixtureQuestion {
  questionId: string;
  type: Schemas['ListeningQuestionType'];
  text: string;
  options: string[];
  answer: 'A' | 'B' | 'C' | 'D';
  explanation: string;
  evidenceLine?: number;
}

interface FixtureClip {
  clipId: string;
  title: string;
  topic: string;
  cefrLevel: CefrLevel;
  orderIndex: number;
  lines: { speaker: string; en: string; vi: string }[];
  questions: FixtureQuestion[];
}

export interface ListeningFixture {
  settings: {
    audioUrl: string;
    audioFailedUrl: string;
    audioUrlTtlSec: number;
    durationSec: number;
    scenarioBestStars: number;
    starBands: { minPercent: number; stars: number }[];
  };
  clips: FixtureClip[];
}

export const LISTENING_FIXTURE = listeningFixture as unknown as ListeningFixture;

export const LISTENING_SCENARIOS = {
  audioPending: 'listening.audioPending',
  audioFailed: 'listening.audioFailed',
  submitFailed: 'listening.submitFailed',
  bestStars: 'listening.bestStars',
} as const;

const LEVELS: readonly string[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const LETTERS = ['A', 'B', 'C', 'D'] as const;

interface ListeningState {
  /** Sao tốt nhất theo `userId:clipId`. */
  best: Record<string, number>;
}

const invalid = (field: string, message: string) => fail(422, 'VALIDATION_FAILED', { details: [{ field, message }] });

export function registerListeningHandlers(server: FakeServer): void {
  const data = LISTENING_FIXTURE;
  const state = server.slice<ListeningState>('listening', () => ({ best: {} }));
  const stats = learnerStats(server);
  const key = (userId: string, clipId: string) => `${userId}:${clipId}`;

  /** Sao tốt nhất của người gọi; kịch bản bestStars coi mọi bài chưa làm là đã có sao cố định. */
  const bestOf = (userId: string, clipId: string): number | null => {
    const stored = state.get().best[key(userId, clipId)];
    if (stored !== undefined) return stored;
    return server.isScenario(LISTENING_SCENARIOS.bestStars) ? data.settings.scenarioBestStars : null;
  };

  const clipsAt = (level: string) => data.clips.filter((c) => c.cefrLevel === level).sort((a, b) => a.orderIndex - b.orderIndex);
  const starsFor = (correct: number, total: number): number => {
    const percent = total === 0 ? 0 : (correct * 100) / total;
    return data.settings.starBands.find((b) => percent >= b.minPercent)?.stars ?? 0;
  };

  server.on('GET /practice/listening/topics', (req) => {
    const rawLevel = req.query.get('level');
    // Thiếu `@RequestParam` → 400; có mà sai cấp → 422 không details (ListeningPracticeService.requireLevel nhận cả chữ thường).
    if (rawLevel === null) return missingParam();
    const level = rawLevel.trim().toUpperCase();
    if (!LEVELS.includes(level)) return fail(422, 'VALIDATION_FAILED');
    if (server.isScenario(EMPTY_SCENARIO)) return reply<ListeningTopicsResponse>(200, []);
    const byTopic = new Map<string, FixtureClip[]>();
    for (const c of clipsAt(level)) byTopic.set(c.topic, [...(byTopic.get(c.topic) ?? []), c]);
    const topics = [...byTopic.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([topic, clips]): ListeningTopicsResponse[number] => {
        const bests = clips.map((c) => bestOf(req.userId!, c.clipId)).filter((v): v is number => v !== null);
        return { topic, clipCount: clips.length, completedCount: bests.length, bestStars: bests.length ? Math.max(...bests) : null };
      });
    return reply<ListeningTopicsResponse>(200, topics);
  });

  server.on('GET /practice/listening/clips', (req) => {
    const topic = req.query.get('topic');
    const rawLevel = req.query.get('level');
    if (topic === null || rawLevel === null) return missingParam();
    if (!topic.trim()) return fail(422, 'VALIDATION_FAILED');
    const level = rawLevel.trim().toUpperCase();
    if (!LEVELS.includes(level)) return fail(422, 'VALIDATION_FAILED');
    if (server.isScenario(EMPTY_SCENARIO)) return reply<Schemas['ListeningClipItem'][]>(200, []);
    const items = clipsAt(level)
      .filter((c) => c.topic.toLowerCase() === topic.trim().toLowerCase())
      .map(
        (c): Schemas['ListeningClipItem'] => ({
          clipId: c.clipId,
          title: c.title,
          orderIndex: c.orderIndex,
          durationSec: data.settings.durationSec,
          questionCount: c.questions.length,
          bestStars: bestOf(req.userId!, c.clipId),
        }),
      );
    return reply<Schemas['ListeningClipItem'][]>(200, items);
  });

  server.on('GET /practice/listening/clips/{clipId}', (req) => {
    const clip = data.clips.find((c) => c.clipId === req.params.clipId);
    // Bài đã retire hoặc chưa có audio (API-52): 404. Danh sách vẫn hiện bài này để thử trạng thái "audio chưa sẵn sàng".
    if (!clip || server.isScenario(LISTENING_SCENARIOS.audioPending)) return fail(404, 'CLIP_NOT_FOUND');
    const audioUrl = server.isScenario(LISTENING_SCENARIOS.audioFailed) ? data.settings.audioFailedUrl : data.settings.audioUrl;
    return reply<Schemas['ListeningClipView']>(200, {
      clipId: clip.clipId,
      title: clip.title,
      topic: clip.topic,
      cefrLevel: clip.cefrLevel,
      durationSec: data.settings.durationSec,
      audioUrl,
      audioUrlExpiresAt: new Date(server.now() + data.settings.audioUrlTtlSec * 1000).toISOString(),
      bestStars: bestOf(req.userId!, clip.clipId),
      questions: clip.questions.map((q) => ({
        questionId: q.questionId,
        type: q.type,
        text: q.text,
        options: q.options,
        correctAnswer: q.answer,
        explanation: q.explanation,
        evidenceLine: q.evidenceLine ?? null,
      })),
      transcript: clip.lines,
    });
  });

  server.on('POST /practice/listening/sessions', (req) => {
    const body = (req.body ?? {}) as Partial<Schemas['ListeningSubmitRequest']>;
    const userId = req.userId!;
    if (typeof body.sessionId !== 'string' || !body.sessionId) return invalid('sessionId', 'required');
    if (typeof body.clipId !== 'string' || !body.clipId) return invalid('clipId', 'required');
    if (!Array.isArray(body.answers) || body.answers.length === 0) return invalid('answers', 'required');
    const clip = data.clips.find((c) => c.clipId === body.clipId);
    if (!clip) return fail(404, 'CLIP_NOT_FOUND');
    if (server.isScenario(LISTENING_SCENARIOS.submitFailed)) return fail(503, 'SERVICE_UNAVAILABLE');
    const sessionId = body.sessionId;
    const answers = body.answers;

    return server.idempotent(req, { id: sessionId, conflictCode: 'SESSION_ID_CONFLICT' }, () => {
      const given = new Map<string, string>();
      for (const a of answers) {
        if (!LETTERS.includes(a.selectedAnswer as (typeof LETTERS)[number])) return fail(422, 'INVALID_ANSWER');
        if (given.has(a.questionId)) return fail(422, 'ANSWERS_MISMATCH');
        given.set(a.questionId, a.selectedAnswer);
      }
      const ids = clip.questions.map((q) => q.questionId);
      if (given.size !== ids.length || ids.some((id) => !given.has(id))) return fail(422, 'ANSWERS_MISMATCH');

      const results = clip.questions.map((q) => ({
        questionId: q.questionId,
        selectedAnswer: given.get(q.questionId)!,
        correctAnswer: q.answer,
        correct: given.get(q.questionId) === q.answer,
        explanation: q.explanation,
      }));
      const correctCount = results.filter((r) => r.correct).length;
      const stars = starsFor(correctCount, results.length);
      const previousBest = bestOf(userId, clip.clipId) ?? 0;
      state.set({ best: { ...state.get().best, [key(userId, clip.clipId)]: Math.max(previousBest, stars) } });
      // BR-36: làm lại chỉ cộng phần tăng.
      stats.record(userId, 'listening', sessionId, Math.max(0, stars - previousBest));
      return reply<Schemas['ListeningSessionResult']>(200, {
        sessionId,
        clipId: clip.clipId,
        correctCount,
        totalQuestions: results.length,
        stars,
        previousBest,
        starsAdded: Math.max(0, stars - previousBest),
        completedAt: new Date(server.now()).toISOString(),
        results,
        transcript: clip.lines,
      });
    });
  });

  for (const [id, description] of [
    [LISTENING_SCENARIOS.audioPending, 'Listening: bài chưa có audio (chi tiết 404 CLIP_NOT_FOUND, danh sách vẫn hiện bài)'],
    [LISTENING_SCENARIOS.audioFailed, 'Listening: URL audio hỏng (lỗi phát audio)'],
    [LISTENING_SCENARIOS.submitFailed, 'Listening: nộp đáp án lỗi (503, bài ở lại outbox)'],
    [LISTENING_SCENARIOS.bestStars, `Listening: mọi bài chưa làm coi như đã có ${LISTENING_FIXTURE.settings.scenarioBestStars} sao (làm lại chỉ cộng phần tăng)`],
  ] as const) {
    server.defineScenario({ id, description });
  }
}
