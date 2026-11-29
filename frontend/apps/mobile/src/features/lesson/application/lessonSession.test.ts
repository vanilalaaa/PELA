import { describe, expect, it } from 'vitest';
import lessonFixture from '@pela/fixtures/mock/lesson.json';
import {
  answerCurrent,
  completeCard,
  currentItem,
  firstTryScore,
  isCorrect,
  isFinished,
  parseLessonSession,
  progress,
  provisionalStars,
  startSession,
  toSubmitInput,
  type LessonSessionState,
} from './lessonSession';
import type { LessonContent, LessonQuestionItem } from './types';

const content = lessonFixture.lesson as unknown as LessonContent;
const T = '2026-11-26T10:00:00.000Z';
const q = (s: LessonSessionState) => currentItem(s, content) as LessonQuestionItem;

/** Đi qua mọi mục, trả lời đúng ngay (hoặc theo `pick`). */
function play(pick: (item: LessonQuestionItem, s: LessonSessionState) => string = (i) => i.correctAnswer) {
  let s = startSession(content, 'sess-1', T);
  let guard = 0;
  while (!isFinished(s) && guard++ < 100) {
    const item = currentItem(s, content)!;
    s = item.kind === 'card' ? completeCard(s) : answerCurrent(s, content, pick(item, s), T).state;
  }
  return s;
}

describe('lessonSession', () => {
  it('giữ thứ tự server: thẻ từ mới xen câu hỏi', () => {
    const s = startSession(content, 'sess-1', T);
    expect(s.queue).toEqual(content.items.map((i) => i.itemId));
    expect(currentItem(s, content)?.kind).toBe('card');
  });

  it('đúng hết: hoàn thành, 100% đúng lần đầu, 5 sao tạm tính', () => {
    const s = play();
    expect(isFinished(s)).toBe(true);
    expect(firstTryScore(s, content)).toEqual({ correct: 6, total: 6 });
    expect(provisionalStars(s, content)).toBe(5);
    expect(progress(s, content)).toBe(1);
  });

  it('BR-21: sai thì hiện đáp án, câu về cuối hàng', () => {
    let s = completeCard(completeCard(startSession(content, 'sess-1', T)));
    const first = q(s);
    const r = answerCurrent(s, content, 'sai', T);
    expect(r.outcome).toEqual({ kind: 'wrong', correctAnswer: first.correctAnswer, streak: 1 });
    s = r.state;
    expect(s.queue.at(-1)).toBe(first.itemId);
    expect(s.queue[0]).not.toBe(first.itemId);
    expect(s.passed).not.toContain(first.itemId);
  });

  it('BR-21: sai 3 lần liên tiếp → hiện đáp án, tính qua, đánh dấu forcedPass (FLOW-18)', () => {
    let s = completeCard(completeCard(startSession(content, 'sess-1', T)));
    const target = q(s).itemId;
    // Chỉ còn đúng câu này trong hàng để lần nào cũng gặp lại nó.
    s = { ...s, queue: [target] };
    s = answerCurrent(s, content, 'x', T).state;
    s = answerCurrent(s, content, 'y', T).state;
    const r = answerCurrent(s, content, 'z', T);
    expect(r.outcome.kind).toBe('revealed');
    expect(r.state.forcedPass).toEqual([target]);
    expect(r.state.passed).toContain(target);
    expect(isFinished(r.state)).toBe(true);
    expect(r.state.answers.map((a) => a.attemptNo)).toEqual([1, 2, 3]);
  });

  it('đúng xen giữa thì chuỗi sai đặt lại', () => {
    let s = completeCard(completeCard(startSession(content, 'sess-1', T)));
    const target = q(s);
    s = { ...s, queue: [target.itemId] };
    s = answerCurrent(s, content, 'x', T).state;
    s = answerCurrent(s, content, 'y', T).state;
    const r = answerCurrent(s, content, target.correctAnswer, T);
    expect(r.outcome.kind).toBe('correct');
    expect(r.state.forcedPass).toEqual([]);
  });

  it('độ chính xác chỉ tính lần thử đầu (sai rồi đúng vẫn là sai)', () => {
    const wrongOnce = new Set<string>();
    const s = play((item) => {
      if (item.type === 'mcq' && !wrongOnce.has(item.itemId)) {
        wrongOnce.add(item.itemId);
        return 'sai';
      }
      return item.correctAnswer;
    });
    expect(firstTryScore(s, content)).toEqual({ correct: 4, total: 6 });
    // 4/6 = 66.7% → 3 sao theo bands mặc định.
    expect(provisionalStars(s, content)).toBe(3);
  });

  it('gõ tay: bỏ khoảng trắng, không phân biệt hoa thường; chọn đáp án: so nguyên văn', () => {
    const fill = content.items.find((i) => i.kind === 'question' && i.type === 'fill_blank') as LessonQuestionItem;
    expect(isCorrect(fill, '  NIECE ')).toBe(true);
    expect(isCorrect(fill, 'nie ce')).toBe(false);
    const mcq = content.items.find((i) => i.kind === 'question' && i.type === 'mcq') as LessonQuestionItem;
    expect(isCorrect(mcq, mcq.correctAnswer.toUpperCase())).toBe(false);
  });

  it('nộp: đáp án thô kèm attemptNo, không có sao', () => {
    const s = play();
    const input = toSubmitInput(s, T);
    expect(input).toMatchObject({ sessionId: 'sess-1', lessonId: content.lessonId, startedAt: T, completedAt: T });
    expect(input.answers).toHaveLength(6);
    expect(JSON.stringify(input)).not.toMatch(/stars/i);
  });

  it('parseLessonSession: nhận bản lưu hợp lệ, từ chối khác bài / hỏng / mục lạ', () => {
    const s = completeCard(startSession(content, 'sess-1', T));
    expect(parseLessonSession(JSON.parse(JSON.stringify(s)), content)).toEqual(s);
    expect(parseLessonSession({ ...s, lessonId: 'other' }, content)).toBeNull();
    expect(parseLessonSession({ ...s, queue: ['ghost'] }, content)).toBeNull();
    expect(parseLessonSession('junk', content)).toBeNull();
  });
});
