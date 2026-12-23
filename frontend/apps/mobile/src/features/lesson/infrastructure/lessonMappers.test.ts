import { describe, expect, it } from 'vitest';
import type { LessonDto } from '../../../core/infrastructure/http/contractTypes';
import { toLessonContent } from './lessonMappers';

const card = { kind: 'card', itemId: 'c1', vocab: { vocabId: 'v1', word: 'mother', partOfSpeech: 'noun', ipa: null, meaning: 'mẹ', audioUrl: 'https://x/mother.mp3', exampleSentence: null, exampleMeaning: null } };
const question = (extra: Record<string, unknown>) => ({
  kind: 'question',
  itemId: 'i2',
  question: { questionId: 'q1', vocabId: 'v1', type: 'listen_choose', prompt: 'p', options: ['a', 'b', 'c', 'd'], correctAnswer: 'a', ...extra },
});
const lesson = (items: unknown[]) =>
  ({ lessonId: 'l', topicId: 't', topicName: 'T', topicOrder: 1, lessonOrder: 1, lessonCount: 3, starBands: [20, 40, 60, 80, 100], bestStars: null, items }) as unknown as LessonDto;

describe('toLessonContent (API-62)', () => {
  it('giữ wordInfo (trường tùy chọn thành null), câu nghe lấy audio của thẻ cùng từ', () => {
    const wordInfo = { word: 'mother', meaning: 'mẹ', partOfSpeech: 'noun' };
    const c = toLessonContent(lesson([card, question({ wordInfo })]));
    const q = c.items.find((i) => i.kind === 'question');
    expect(q).toMatchObject({
      wordInfo: { word: 'mother', meaning: 'mẹ', partOfSpeech: 'noun', ipa: null, exampleSentence: null, exampleMeaning: null },
      audioUrl: 'https://x/mother.mp3',
    });
  });

  it('thiếu wordInfo thì để null (ẩn dòng Giải thích), vẫn có đáp án đúng', () => {
    const c = toLessonContent(lesson([card, question({})]));
    const q = c.items.find((i) => i.kind === 'question');
    expect(q).toMatchObject({ wordInfo: null, correctAnswer: 'a' });
  });
});
