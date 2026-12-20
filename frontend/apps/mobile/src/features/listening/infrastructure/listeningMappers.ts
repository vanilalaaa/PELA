import type { Schemas, paths } from '@pela/api-contract';
import { ANSWER_LETTERS, type AnswerLetter, type ListeningClip, type ListeningClipSummary, type ListeningResult, type ListeningTopic } from '../application/types';

/** Phản hồi 200 của `GET /practice/listening/topics` (openapi không đặt tên schema cho một mục). */
export type ListeningTopicsResponse = paths['/practice/listening/topics']['get']['responses'][200]['content']['application/json'];

const asLetter = (v: unknown): AnswerLetter | null => ((ANSWER_LETTERS as readonly unknown[]).includes(v) ? (v as AnswerLetter) : null);
const nonEmpty = (v: string | null | undefined): string | null => (v && v.trim() ? v : null);

/** `GET /practice/listening/topics` → chủ đề kèm tiến độ (API-57). */
export const toListeningTopics = (dto: ListeningTopicsResponse): ListeningTopic[] =>
  dto.map((t) => ({ topic: t.topic, clipCount: t.clipCount, completedCount: t.completedCount, bestStars: t.bestStars }));

/** `GET /practice/listening/clips`: giữ đúng thứ tự server trả (Admin đặt, DE-5). */
export const toListeningClipSummaries = (dto: Schemas['ListeningClipItem'][]): ListeningClipSummary[] =>
  dto.map((c) => ({
    clipId: c.clipId,
    title: c.title,
    orderIndex: c.orderIndex,
    durationSec: c.durationSec ?? null,
    questionCount: c.questionCount,
    bestStars: c.bestStars ?? null,
  }));

/** `GET /practice/listening/clips/{clipId}` (kèm đáp án, giải thích, căn cứ và lời thoại, API-57) → bài nghe. */
export const toListeningClip = (dto: Schemas['ListeningClipView']): ListeningClip => ({
  clipId: dto.clipId,
  title: dto.title,
  topic: dto.topic,
  cefrLevel: dto.cefrLevel,
  durationSec: dto.durationSec ?? null,
  audioUrl: dto.audioUrl,
  audioUrlExpiresAt: dto.audioUrlExpiresAt,
  bestStars: dto.bestStars ?? null,
  questions: dto.questions.map((q) => ({
    questionId: q.questionId,
    type: q.type,
    text: q.text,
    options: q.options,
    correctAnswer: asLetter(q.correctAnswer),
    explanation: nonEmpty(q.explanation),
    evidenceLine: typeof q.evidenceLine === 'number' ? q.evidenceLine : null,
  })),
  transcript: dto.transcript.map((l) => ({ speaker: l.speaker, en: l.en, vi: l.vi })),
});

/** `POST /practice/listening/sessions` → kết quả (cùng hình dạng; chỉ đổi sang kiểu của feature). */
export const toListeningResult = (dto: Schemas['ListeningSessionResult']): ListeningResult => ({
  sessionId: dto.sessionId,
  clipId: dto.clipId,
  correctCount: dto.correctCount,
  totalQuestions: dto.totalQuestions,
  stars: dto.stars,
  previousBest: dto.previousBest,
  starsAdded: dto.starsAdded,
  completedAt: dto.completedAt,
  results: dto.results,
  transcript: dto.transcript,
});
