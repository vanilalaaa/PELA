import { describe, expect, it } from 'vitest';
import { createFakeServer } from './createFakeServer';
import { LEARNING_SETTINGS, SEED_LEARNER_ID, learningModel } from './learningModel';

const model = () => learningModel(createFakeServer({ now: () => Date.parse('2026-12-18T03:00:00Z') }));
const A2 = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;

describe('learningModel.finalTestQuestions', () => {
  it('Final Test có câu nghe (như backend), đủ số câu, vị trí liên tục từ 1, ở mọi Topic và lượt thi', () => {
    const m = model();
    let checked = 0;
    let listening = 0;
    for (const level of A2) {
      for (const topic of m.levelTopics(level)) {
        if (m.wordsOfTopic(topic.topicId).length < LEARNING_SETTINGS.finalTestQuestionCount) continue;
        for (const attempt of [1, 2, 3]) {
          const qs = m.finalTestQuestions(SEED_LEARNER_ID, topic.topicId, 1, attempt);
          const listen = qs.filter((q) => q.type === 'listen_choose');
          expect(listen.every((q) => /^mock:\/\/audio\//.test(q.audioUrl ?? ''))).toBe(true);
          listening += listen.length;
          expect(qs).toHaveLength(LEARNING_SETTINGS.finalTestQuestionCount);
          expect(qs.map((q) => q.position)).toEqual(qs.map((_, i) => i + 1));
          checked += 1;
        }
      }
    }
    expect(checked).toBeGreaterThan(0);
    expect(listening).toBeGreaterThan(0);
  });

  it('cùng lượt thi thì cùng đề (seed ổn định)', () => {
    const m = model();
    const topic = m.levelTopics('A2')[1]!;
    const a = m.finalTestQuestions(SEED_LEARNER_ID, topic.topicId, 1, 1);
    const b = m.finalTestQuestions(SEED_LEARNER_ID, topic.topicId, 1, 1);
    expect(a.map((q) => q.questionId)).toEqual(b.map((q) => q.questionId));
  });

  it('Bài học vẫn có câu nghe ở ít nhất một bài', () => {
    const m = model();
    const withListen = A2.flatMap((l) => m.levelTopics(l))
      .flatMap((t) => m.wordsOfTopic(t.topicId).map((w) => w.lessonId))
      .filter((id, i, all) => all.indexOf(id) === i)
      .filter((id) => m.lessonItems(id).questions.some((q) => q.type === 'listen_choose'));
    expect(withListen.length).toBeGreaterThan(0);
  });
});
