import type { SyncChanges, SyncTableName } from '../application/syncPullTypes';

/**
 * Hàng của `GET /sync/pull` → cột WatermelonDB (schema.ts). Thời điểm (date-time) thành epoch ms, ngày (date) giữ chuỗi
 * `YYYY-MM-DD`, JSON thành chuỗi. Bảng nội dung pull chỉ có bản đã publish, nên `status` ghi `published`.
 */

type RowOf<T extends SyncTableName> = SyncChanges[T]['updated'][number];
export type RawColumns = Record<string, string | number | boolean | null>;

/** Tên bảng trên máy theo tên bảng của hợp đồng. */
export const LOCAL_TABLE: Record<SyncTableName, string> = {
  vocabulary: 'vocabulary',
  topic: 'topic',
  lesson: 'lesson',
  lessonVocab: 'lesson_vocab',
  lessonProgress: 'lesson_progress',
  topicProgress: 'topic_progress',
  reviewCard: 'review_card',
  listeningClip: 'listening_clip',
  writingDraft: 'writing_draft',
  streak: 'streak',
  userStats: 'user_stats',
};

/** Bảng có cột `user_id`: khi reset chỉ xóa dòng của người đang kéo. */
export const USER_SCOPED: ReadonlySet<SyncTableName> = new Set(['lessonProgress', 'topicProgress', 'reviewCard', 'writingDraft', 'streak', 'userStats']);

const ms = (iso: string | null | undefined): number | null => (iso ? Date.parse(iso) : null);
const req = (iso: string): number => Date.parse(iso);

const MAPPERS: { [T in SyncTableName]: (row: RowOf<T>, userId: string) => RawColumns } = {
  vocabulary: (r) => ({
    word: r.word,
    meaning: r.meaning,
    part_of_speech: r.partOfSpeech ?? null,
    ipa: r.ipa ?? null,
    example_sentence: r.exampleSentence ?? null,
    example_meaning: r.exampleMeaning ?? null,
    audio_url: r.audioUrl ?? null,
    image_url: r.imageUrl ?? null,
    topic: r.topic ?? null,
    cefr_level: r.cefrLevel ?? null,
    source: r.source,
    owner_user_id: null,
  }),
  topic: (r) => ({ cefr_level: r.cefrLevel, name: r.name, order_index: r.orderIndex, status: 'published', created_at: req(r.createdAt), updated_at: req(r.updatedAt) }),
  lesson: (r) => ({ topic_id: r.topicId, order_index: r.orderIndex, new_word_count: r.newWordCount, status: 'published' }),
  lessonVocab: (r) => ({ lesson_id: r.lessonId, vocab_id: r.vocabId, is_new_word: r.isNewWord }),
  lessonProgress: (r, userId) => ({
    user_id: userId,
    lesson_id: r.lessonId,
    status: r.status,
    stars_earned: r.starsEarned ?? null,
    correct_count: r.correctCount ?? null,
    total_count: r.totalCount ?? null,
    resume_state: r.resumeState ? JSON.stringify(r.resumeState) : null,
    completed_at: ms(r.completedAt),
  }),
  topicProgress: (r, userId) => ({
    user_id: userId,
    topic_id: r.id,
    status: r.status,
    stars_earned_since_lock: r.starsEarnedSinceLock,
    unlock_cycle: r.unlockCycle,
    locked_at: ms(r.lockedAt),
    unlocked_at: ms(r.unlockedAt),
    completed_at: ms(r.completedAt),
  }),
  reviewCard: (r, userId) => ({
    user_id: userId,
    vocab_id: r.vocabId,
    easiness_factor: r.easinessFactor,
    interval_days: r.intervalDays,
    repetition_count: r.repetitionCount,
    error_count: r.errorCount,
    next_review_date: r.nextReviewDate,
    last_reviewed_at: ms(r.lastReviewedAt),
    status: r.status,
    consecutive_incorrect_count: r.consecutiveIncorrectCount,
    needs_reinforcement: r.needsReinforcement,
    origin: r.origin,
    in_pool: r.inPool,
    created_at: req(r.createdAt),
    updated_at: req(r.updatedAt),
  }),
  // URL audio và transcript không có trong pull (lấy ở GET /practice/listening/clips/{clipId}).
  listeningClip: (r) => ({
    topic: r.topic,
    title: r.title,
    cefr_level: r.cefrLevel,
    order_index: r.orderIndex,
    audio_url: '',
    duration_sec: r.durationSec ?? null,
    transcript: '',
    status: 'published',
    created_at: req(r.createdAt),
  }),
  writingDraft: (r, userId) => ({
    user_id: userId,
    prompt_id: r.promptQuestionId ?? null,
    content: r.text,
    word_count: r.wordCount,
    title: r.title ?? null,
    status: 'draft',
    created_at: req(r.createdAt),
    updated_at: req(r.updatedAt),
  }),
  streak: (r, userId) => ({
    user_id: userId,
    current_streak: r.currentStreak,
    longest_streak: r.longestStreak,
    restores_used: r.restoresUsed,
    restores_month: r.restoresMonth ?? null,
    broken_streak: r.brokenStreak ?? null,
    broken_on: r.brokenOn ?? null,
    last_active_date: r.lastActiveDate ?? null,
  }),
  userStats: (r, userId) => ({
    user_id: userId,
    lessons_completed: r.lessonsCompleted,
    words_mastered: r.wordsMastered,
    final_tests_passed: r.finalTestsPassed,
    writings_submitted: r.writingsSubmitted,
    listening_completed: r.listeningCompleted,
    daily_challenges_done: r.dailyChallengesDone,
    friends_count: r.friendsCount,
    star_total: r.starTotal,
    updated_at: req(r.updatedAt),
  }),
};

export function toRawColumns<T extends SyncTableName>(table: T, row: RowOf<T>, userId: string): RawColumns {
  return MAPPERS[table](row, userId);
}
