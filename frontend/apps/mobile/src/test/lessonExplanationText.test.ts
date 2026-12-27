import { describe, expect, it } from 'vitest';
import en from '../core/infrastructure/i18n/locales/en.json';
import vi from '../core/infrastructure/i18n/locales/vi.json';
import { lessonExplanation, type LessonWordInfo } from '../features/lesson/application/explanation';

/** Mỗi dòng giải thích (API-62) có mẫu câu ở cả vi và en, và mẫu chỉ dùng tham số mà dòng đó truyền. */
const INFO: LessonWordInfo = { word: 'w', meaning: 'm', partOfSpeech: 'noun', ipa: 'i', exampleSentence: 's', exampleMeaning: 'sm' };
const placeholders = (s: string) => [...s.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]!);

describe('mẫu câu lesson.explain', () => {
  const lines = (['mcq', 'fill_blank', 'spelling', 'listen_choose'] as const).flatMap((type) =>
    [true, false].flatMap((ok) =>
      ['m', 'w'].flatMap((answer) => [
        ...lessonExplanation({ type, correctAnswer: answer, wordInfo: INFO }, ok, 'other'),
        ...lessonExplanation({ type, correctAnswer: answer, wordInfo: { ...INFO, meaning: '', exampleMeaning: null } }, ok),
      ]),
    ),
  );

  it.each([
    ['vi', vi],
    ['en', en],
  ])('%s: đủ khóa và tham số', (_, locale) => {
    const templates = (locale as { lesson: { explain: Record<string, string> } }).lesson.explain;
    for (const line of lines) {
      const template = templates[line.key];
      expect(template, line.key).toBeTypeOf('string');
      for (const name of placeholders(template!)) expect(Object.keys(line.params), `${line.key}.${name}`).toContain(name);
    }
  });
});
