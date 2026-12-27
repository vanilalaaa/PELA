import { describe, expect, it } from 'vitest';
import { toListeningClip, toListeningClipSummaries, toListeningTopics } from './listeningMappers';
import type { Schemas } from '@pela/api-contract';

const clipDto = (q: Record<string, unknown>) =>
  ({
    clipId: 'c1', title: 'T', topic: 'Travel', cefrLevel: 'A2', audioUrl: 'https://x/a.mp3', audioUrlExpiresAt: '2026-01-01T00:00:00Z', transcript: [],
    questions: [{ questionId: 'q1', type: 'choose_heard', text: 'x', options: ['a', 'b', 'c', 'd'], ...q }],
  }) as unknown as Schemas['ListeningClipView'];

describe('listeningMappers', () => {
  it('topic: giữ tiến độ do server trả (API-57); chưa làm bài nào thì bestStars null', () => {
    expect(
      toListeningTopics([
        { topic: 'Travel', clipCount: 2, completedCount: 0, bestStars: null },
        { topic: 'Work', clipCount: 1, completedCount: 1, bestStars: 4 },
      ]),
    ).toEqual([
      { topic: 'Travel', clipCount: 2, completedCount: 0, bestStars: null },
      { topic: 'Work', clipCount: 1, completedCount: 1, bestStars: 4 },
    ]);
  });

  it('danh sách bài: giữ thứ tự server, thiếu thời lượng và sao thì null', () => {
    const out = toListeningClipSummaries([
      { clipId: 'b', title: 'B', orderIndex: 2, questionCount: 3 },
      { clipId: 'a', title: 'A', orderIndex: 1, questionCount: 3, durationSec: 40, bestStars: 5 },
    ] as never);
    expect(out.map((c) => c.clipId)).toEqual(['b', 'a']);
    expect(out[0]).toMatchObject({ durationSec: null, bestStars: null });
    expect(out[1]).toMatchObject({ durationSec: 40, bestStars: 5 });
  });

  it('chi tiết bài: đáp án và giải thích hợp lệ thì giữ, thiếu hoặc sai (dữ liệu cache cũ) thì null', () => {
    expect(toListeningClip(clipDto({ correctAnswer: 'C', explanation: 'Vì sao' })).questions[0]).toMatchObject({ correctAnswer: 'C', explanation: 'Vì sao' });
    expect(toListeningClip(clipDto({})).questions[0]).toMatchObject({ correctAnswer: null, explanation: null });
    expect(toListeningClip(clipDto({ correctAnswer: 'E', explanation: '  ' })).questions[0]).toMatchObject({ correctAnswer: null, explanation: null });
  });
});
