import { describe, expect, it } from 'vitest';
import type { Database, Model } from '@nozbe/watermelondb';
import { createTestDatabase } from '../../../test/createTestDatabase';
import { createWatermelonOfflineChallengeSource } from './WatermelonOfflineChallengeSource';

async function insert(db: Database, table: string, rows: Record<string, unknown>[]) {
  await db.write(async () => {
    await db.batch(rows.map((r) => db.get<Model>(table).prepareCreateFromDirtyRaw(r as never)));
  });
}

describe('WatermelonOfflineChallengeSource', () => {
  it('đọc thẻ của đúng learner, từ vựng và từ của Lesson kèm Topic chứa Lesson', async () => {
    const db = createTestDatabase();
    await insert(db, 'topic', [{ id: 't1', name: 'Family', cefr_level: 'A2', order_index: 3, status: 'published', created_at: 0, updated_at: 0 }]);
    await insert(db, 'lesson', [
      { id: 'l1', topic_id: 't1', order_index: 1, new_word_count: 1, status: 'published' },
      { id: 'l9', topic_id: 'missing', order_index: 1, new_word_count: 1, status: 'published' },
    ]);
    await insert(db, 'lesson_vocab', [
      { id: 'lv1', lesson_id: 'l1', vocab_id: 'v1', is_new_word: true },
      { id: 'lv9', lesson_id: 'l9', vocab_id: 'v2', is_new_word: true },
    ]);
    await insert(db, 'vocabulary', [{ id: 'v1', word: 'uncle', meaning: 'chú', ipa: '/ˈʌŋkl/', example_sentence: 'My uncle is a doctor.', source: 'curated' }]);
    const card = { vocab_id: 'v1', easiness_factor: 2.5, interval_days: 1, repetition_count: 1, error_count: 0, next_review_date: '2026-12-20', status: 'learning', origin: 'lesson', created_at: 0, updated_at: 0 };
    await insert(db, 'review_card', [
      { ...card, id: 'c1', user_id: 'u1', in_pool: true, needs_reinforcement: true, consecutive_incorrect_count: 3, error_count: 2 },
      { ...card, id: 'c3', user_id: 'u1', in_pool: true, needs_reinforcement: false, consecutive_incorrect_count: 0, error_count: 4, last_reviewed_at: 1_766_000_000_000 },
      { ...card, id: 'c2', user_id: 'u2', in_pool: false, needs_reinforcement: false, consecutive_incorrect_count: 0 },
    ]);
    await insert(db, 'lesson_progress', [
      { id: 'p1', user_id: 'u1', lesson_id: 'l1', status: 'completed' },
      { id: 'p2', user_id: 'u2', lesson_id: 'l9', status: 'completed' },
      { id: 'p3', user_id: 'u1', lesson_id: 'l9', status: 'in_progress' },
    ]);
    const config = { dailySizeByMinutes: { '5': 10 }, generatorVersion: 1 };
    const source = createWatermelonOfflineChallengeSource(async () => db, async () => ({ level: 'A2', config }));
    const data = await source.load('u1');
    expect(data.level).toBe('A2');
    expect(data.config).toEqual(config);
    expect([...data.cards].sort((x, y) => x.cardId.localeCompare(y.cardId))).toEqual([
      { cardId: 'c1', vocabId: 'v1', inPool: true, nextReviewDate: '2026-12-20', needsReinforcement: true, consecutiveIncorrectCount: 3, errorCount: 2, lastReviewedAt: null },
      { cardId: 'c3', vocabId: 'v1', inPool: true, nextReviewDate: '2026-12-20', needsReinforcement: false, consecutiveIncorrectCount: 0, errorCount: 4, lastReviewedAt: 1_766_000_000_000 },
    ]);
    expect(data.vocabulary).toEqual([
      { vocabId: 'v1', word: 'uncle', meaning: 'chú', ipa: '/ˈʌŋkl/', partOfSpeech: null, exampleSentence: 'My uncle is a doctor.', exampleMeaning: null, audioUrl: null },
    ]);
    expect(data.learnedVocabIds).toEqual(['v1']);
    expect(data.lessonWords).toEqual([{ vocabId: 'v1', topicName: 'Family', topicLevel: 'A2', topicOrder: 3 }]);
  });
});
