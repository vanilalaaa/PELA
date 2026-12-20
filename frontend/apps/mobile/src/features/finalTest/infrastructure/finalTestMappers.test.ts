import { describe, expect, it } from 'vitest';
import type { FinalTestPaperDto } from '../../../core/infrastructure/http/pendingContracts';
import { toFinalTestPaper } from './finalTestMappers';

const q = (position: number, type: string, audioUrl?: string | null) => ({
  questionId: `q${position}`,
  vocabId: `v${position}`,
  position,
  type,
  prompt: 'p',
  options: ['a', 'b', 'c', 'd'],
  ...(audioUrl === undefined ? {} : { audioUrl }),
});
const paper = (questions: unknown[]) => ({ attemptId: 'a1', questions }) as unknown as FinalTestPaperDto;

describe('toFinalTestPaper (API-63)', () => {
  it('giữ câu nghe khi server gửi audioUrl', () => {
    const r = toFinalTestPaper(paper([q(2, 'listen_choose', 'https://x/a.mp3'), q(1, 'mcq')]), 't1');
    expect(r.questions.map((x) => [x.questionId, x.audioUrl])).toEqual([['q1', null], ['q2', 'https://x/a.mp3']]);
  });

  it('bỏ câu nghe không có audioUrl, giữ các dạng khác', () => {
    const r = toFinalTestPaper(paper([q(1, 'mcq'), q(2, 'listen_choose'), q(3, 'listen_choose', null), q(4, 'spelling')]), 't1');
    expect(r.questions.map((x) => x.questionId)).toEqual(['q1', 'q4']);
  });
});
