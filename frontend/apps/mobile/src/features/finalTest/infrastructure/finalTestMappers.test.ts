import { describe, expect, it } from 'vitest';
import type { FinalTestPaperDto } from '../../../core/infrastructure/http/pendingContracts';
import type { FinalTestAttemptsPendingDto, RoadmapTopicDto } from '../../../core/infrastructure/http/pendingContracts';
import { toFinalTestPaper, toFinalTestStatus } from './finalTestMappers';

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

  it('giữ câu nghe không có audioUrl (audioUrl = null), không bỏ câu nào', () => {
    const r = toFinalTestPaper(paper([q(1, 'mcq'), q(2, 'listen_choose'), q(3, 'listen_choose', null), q(4, 'spelling')]), 't1');
    expect(r.questions.map((x) => [x.questionId, x.audioUrl])).toEqual([['q1', null], ['q2', null], ['q3', null], ['q4', null]]);
  });

  it('đủ 20 câu khi có cả câu nghe có và thiếu audio', () => {
    const list = Array.from({ length: 20 }, (_, i) => (i % 4 === 0 ? q(i + 1, 'listen_choose', i % 8 === 0 ? 'https://x/a.mp3' : null) : q(i + 1, 'mcq')));
    const r = toFinalTestPaper(paper(list), 't1');
    expect(r.questions).toHaveLength(20);
    expect(r.questions.filter((x) => x.type === 'listen_choose' && x.audioUrl)).toHaveLength(3);
  });
});

describe('toFinalTestStatus: lockReason', () => {
  const topic = { topicId: 't1', name: 'Daily Life', orderIndex: 2, finalTest: { questionCount: 20 } } as unknown as RoadmapTopicDto;
  const attempts = (lockReason: string | null, finalTestStatus = 'locked') =>
    ({ finalTestStatus, lockReason, unlockCycle: 1, attemptsUsed: 0, attemptsAllowed: 3, starsEarnedSinceLock: 0, starsRequiredToUnlock: 30, attempts: [] }) as unknown as FinalTestAttemptsPendingDto;

  it('final_test_failed → khóa riêng (locked, giữ lý do)', () => {
    expect(toFinalTestStatus(topic, attempts('final_test_failed'), [])).toMatchObject({ locked: true, lockReason: 'final_test_failed' });
  });

  it('lessons_incomplete → chưa mở, không phải khóa', () => {
    expect(toFinalTestStatus(topic, attempts('lessons_incomplete'), [])).toMatchObject({ locked: false, lockReason: 'lessons_incomplete' });
  });

  it('lý do chưa biết (kể cả previous_topic, level_locked) → khóa chung', () => {
    for (const reason of ['previous_topic', 'level_locked', 'ly_do_la']) {
      expect(toFinalTestStatus(topic, attempts(reason), [])).toMatchObject({ locked: true, lockReason: reason });
    }
  });

  it('không có lý do khóa thì không khóa', () => {
    expect(toFinalTestStatus(topic, attempts(null, 'available'), [])).toMatchObject({ locked: false, lockReason: null });
  });
});
