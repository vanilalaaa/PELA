import { describe, expect, it } from 'vitest';
import lessonFixture from '@pela/fixtures/mock/lesson.json';
import { capitalize, countKinds, highlight, questionNumber, spellingState, splitBlank, vocabOf } from './lessonView';
import { startSession } from './lessonSession';
import type { LessonContent, LessonQuestionItem } from './types';

const content = lessonFixture.lesson as unknown as LessonContent;

describe('lessonView', () => {
  it('đếm dạng bài', () => {
    expect(countKinds(content)).toEqual({ card: 4, mcq: 2, listen_choose: 1, spelling: 1, fill_blank: 2 });
  });
  it('số câu hiện tại', () => {
    expect(questionNumber(startSession(content, 's', 't'), content)).toEqual({ n: 1, total: 6 });
  });
  it('tách câu điền từ', () => {
    expect(splitBlank("My sister's daughter is my ___.")).toEqual({ before: "My sister's daughter is my", after: '.' });
    expect(splitBlank('no blank')).toEqual({ before: 'no blank', after: '' });
  });
  it('ghép chữ: ghép theo thứ tự chọn, đủ ô khi bằng độ dài đáp án', () => {
    const sp = content.items.find((i) => i.kind === 'question' && i.type === 'spelling') as LessonQuestionItem;
    const idx = (ch: string) => sp.options.indexOf(ch);
    const s = spellingState(sp, ['C', 'O', 'U', 'S', 'I', 'N'].map(idx));
    expect(s).toMatchObject({ slots: 6, word: 'COUSIN', full: true });
    expect(spellingState(sp, [idx('C')]).full).toBe(false);
  });
  it('tra từ vựng theo vocabId', () => {
    expect(vocabOf(content, content.vocabulary[0]!.vocabId)?.word).toBe('aunt');
    expect(vocabOf(content, 'x')).toBeNull();
  });
  it('tô từ trong câu ví dụ, viết hoa chữ đầu', () => {
    expect(highlight('My Cousin and my cousin.', 'cousin')).toEqual([
      { text: 'My ', hit: false },
      { text: 'Cousin', hit: true },
      { text: ' and my ', hit: false },
      { text: 'cousin', hit: true },
      { text: '.', hit: false },
    ]);
    expect(capitalize('aunt')).toBe('Aunt');
  });
});
