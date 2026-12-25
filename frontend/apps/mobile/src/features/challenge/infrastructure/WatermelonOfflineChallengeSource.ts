import { Q, type Database, type Model } from '@nozbe/watermelondb';
import type { OfflineChallengeData, OfflineChallengeSource } from '../application/offlineChallenge';

type RawRecord = Model & { _raw: Record<string, unknown> };
type Row = Record<string, unknown> & { id: string };

const str = (v: unknown) => (typeof v === 'string' ? v : null);

/**
 * Đọc dữ liệu `GET /sync/pull` đã lưu trên máy (bảng `review_card`, `vocabulary`, `lesson_vocab`, `lesson`, `topic`) để sinh
 * Daily offline. Cấp CEFR và `config` do container đưa vào (phiên đăng nhập và trạng thái pull của đúng learner).
 */
export function createWatermelonOfflineChallengeSource(
  getDatabase: () => Promise<Database>,
  context: (userId: string) => Promise<Pick<OfflineChallengeData, 'level' | 'config'>>,
): OfflineChallengeSource {
  return {
    async load(userId) {
      const database = await getDatabase();
      const rows = async (table: string, ...where: Q.Clause[]) => (await database.get<RawRecord>(table).query(...where).fetch()).map((r): Row => ({ ...(r._raw as Record<string, unknown>), id: r.id }));
      const [ctx, cards, vocabulary, lessonVocab, lessons, topics, progress] = await Promise.all([
        context(userId),
        rows('review_card', Q.where('user_id', userId)),
        rows('vocabulary'),
        rows('lesson_vocab'),
        rows('lesson'),
        rows('topic'),
        rows('lesson_progress', Q.where('user_id', userId), Q.where('status', 'completed')),
      ]);
      const completed = new Set(progress.map((p) => String(p.lesson_id)));
      const topicById = new Map(topics.map((t) => [t.id, t]));
      const topicOfLesson = new Map(lessons.map((l) => [l.id, topicById.get(String(l.topic_id))]));
      return {
        ...ctx,
        cards: cards.map((c) => ({
          cardId: c.id,
          vocabId: String(c.vocab_id),
          inPool: c.in_pool === true,
          nextReviewDate: String(c.next_review_date),
          needsReinforcement: c.needs_reinforcement === true,
          consecutiveIncorrectCount: Number(c.consecutive_incorrect_count) || 0,
          errorCount: Number(c.error_count) || 0,
          lastReviewedAt: typeof c.last_reviewed_at === 'number' ? c.last_reviewed_at : null,
        })),
        vocabulary: vocabulary.map((v) => ({
          vocabId: v.id,
          word: String(v.word),
          meaning: String(v.meaning),
          ipa: str(v.ipa),
          partOfSpeech: str(v.part_of_speech),
          exampleSentence: str(v.example_sentence),
          exampleMeaning: str(v.example_meaning),
          audioUrl: str(v.audio_url),
        })),
        learnedVocabIds: lessonVocab.filter((lv) => completed.has(String(lv.lesson_id))).map((lv) => String(lv.vocab_id)),
        lessonWords: lessonVocab.flatMap((lv) => {
          const topic = topicOfLesson.get(String(lv.lesson_id));
          return topic ? [{ vocabId: String(lv.vocab_id), topicName: String(topic.name), topicLevel: String(topic.cefr_level), topicOrder: Number(topic.order_index) }] : [];
        }),
      };
    },
  };
}
