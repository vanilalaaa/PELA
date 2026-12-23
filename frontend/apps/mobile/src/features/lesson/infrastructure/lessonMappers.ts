import type { StarBands } from '@pela/domain';
import type { CefrLevel, Vocabulary } from '../../../domain/types';
import type { LessonCompleteDto, LessonDto, LessonQuestionDto } from '../../../core/infrastructure/http/contractTypes';
import type { LessonWordInfo } from '../application/explanation';
import type { LessonContent, LessonItem, LessonResult } from '../application/types';

const DEFAULT_BANDS: StarBands = [20, 40, 60, 80, 100];

/** `starBands` openapi (`[{minPercent, stars}]`) → ngưỡng của 1..5 sao; thiếu mức nào thì dùng mặc định. */
export function toStarBands(bands: LessonDto['starBands']): StarBands {
  const at = (stars: number, i: number) => bands.find((b) => b.stars === stars)?.minPercent ?? DEFAULT_BANDS[i]!;
  return [at(1, 0), at(2, 1), at(3, 2), at(4, 3), at(5, 4)];
}

const toVocabulary = (v: NonNullable<LessonDto['items'][number]['vocab']>, level: CefrLevel | null): Vocabulary => ({
  vocabId: v.vocabId ?? '',
  word: v.word ?? '',
  meaning: v.meaning ?? '',
  partOfSpeech: v.partOfSpeech ?? null,
  ipa: v.ipa ?? null,
  exampleSentence: v.exampleSentence ?? null,
  exampleMeaning: v.exampleMeaning ?? null,
  audioUrl: v.audioUrl ?? null,
  imageUrl: v.imageUrl ?? null,
  cefrLevel: level,
});

const toWordInfo = (w: LessonQuestionDto['wordInfo']): LessonWordInfo | null =>
  w
    ? {
        word: w.word,
        meaning: w.meaning,
        partOfSpeech: w.partOfSpeech ?? null,
        ipa: w.ipa ?? null,
        exampleSentence: w.exampleSentence ?? null,
        exampleMeaning: w.exampleMeaning ?? null,
      }
    : null;

/**
 * `GET /lessons/{id}` → `LessonContent`. openapi không có tên bài nên app hiện "Bài {n}". Câu nghe lấy audio từ thẻ của
 * cùng từ (câu hỏi không mang `audioUrl`); `wordInfo` (API-62) để app ghép lời giải thích.
 */
export function toLessonContent(dto: LessonDto): LessonContent {
  const vocabulary = dto.items.flatMap((i) => (i.kind === 'card' && i.vocab ? [toVocabulary(i.vocab, null)] : []));
  const audioOf = new Map(vocabulary.map((v) => [v.vocabId, v.audioUrl]));
  const items: LessonItem[] = dto.items.flatMap((i): LessonItem[] => {
    if (i.kind === 'card' && i.vocab) return [{ kind: 'card', itemId: i.itemId, vocab: toVocabulary(i.vocab, null) }];
    const q: LessonQuestionDto | null | undefined = i.question;
    if (i.kind !== 'question' || !q) return [];
    const vocabId = q.vocabId ?? '';
    return [
      {
        kind: 'question',
        itemId: q.questionId ?? i.itemId,
        vocabId,
        type: q.type ?? 'mcq',
        prompt: q.prompt ?? '',
        options: q.options ?? [],
        correctAnswer: q.correctAnswer ?? '',
        wordInfo: toWordInfo(q.wordInfo),
        audioUrl: q.type === 'listen_choose' ? (audioOf.get(vocabId) ?? null) : null,
        hint: q.hint ?? null,
      },
    ];
  });
  return {
    lessonId: dto.lessonId,
    topicId: dto.topicId,
    topicName: dto.topicName,
    topicOrder: dto.topicOrder,
    lessonOrder: dto.lessonOrder,
    lessonCount: dto.lessonCount,
    items,
    vocabulary,
    starBands: toStarBands(dto.starBands),
    bestStars: dto.bestStars ?? null,
  };
}

export const toLessonResult = (dto: LessonCompleteDto): LessonResult => ({
  lessonId: dto.lessonId,
  correctCount: dto.correctCount,
  totalCount: dto.totalCount,
  starsEarned: dto.starsEarned,
  starsAdded: dto.starsAdded,
});
