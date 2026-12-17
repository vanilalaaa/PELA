import { describe, expect, it } from 'vitest';
import {
  chooseOption,
  checkAnswer,
  currentChoice,
  isAnswered,
  canPlayCurrent,
  currentQuestion,
  feedbackFor,
  hasAnswerKey,
  isComplete,
  nextQuestion,
  optionStates,
  provisionalScore,
  registerPlay,
  replaysLeftCurrent,
  selectAnswer,
  setRate,
  startSession,
  toSubmitInput,
} from './listeningSession';
import type { AnswerLetter, ListeningClip, ListeningQuestion } from './types';

const q = (id: string, answer: AnswerLetter | null = 'B', explanation: string | null = 'Giải thích'): ListeningQuestion => ({
  questionId: id,
  type: 'dialogue_question',
  text: `Question ${id}`,
  options: ['a', 'b', 'c', 'd'],
  correctAnswer: answer, evidenceLine: null,
  explanation,
});

const clip = (questions: ListeningQuestion[]): ListeningClip => ({
  clipId: 'c1',
  title: 'T',
  topic: 'Travel',
  cefrLevel: 'A2',
  durationSec: 1,
  audioUrl: 'https://x/a.mp3',
  audioUrlExpiresAt: '2026-01-01T00:00:00Z',
  bestStars: null,
  questions,
  transcript: [],
});

const start = (c: ListeningClip) => startSession('s1', c, '2026-12-10T01:00:00Z');

describe('nghe lại tối đa 3 lần mỗi câu', () => {
  const c = clip([q('q1'), q('q2')]);

  it('lần phát đầu không tính; sau đó còn đủ 3 lần nghe lại', () => {
    let s = start(c);
    expect(replaysLeftCurrent(s, c)).toBe(3);
    s = registerPlay(s, c);
    expect(s.plays).toEqual({ q1: 1 });
    expect(replaysLeftCurrent(s, c)).toBe(3);
    expect(canPlayCurrent(s, c)).toBe(true);
  });

  it('nghe lại đủ 3 lần thì khóa, lần thứ 4 không ghi thêm', () => {
    let s = start(c);
    for (let i = 0; i < 4; i++) s = registerPlay(s, c);
    expect(s.plays.q1).toBe(4);
    expect(replaysLeftCurrent(s, c)).toBe(0);
    expect(canPlayCurrent(s, c)).toBe(false);
    expect(registerPlay(s, c)).toBe(s);
  });

  it('câu mới đặt lại bộ đếm', () => {
    let s = start(c);
    for (let i = 0; i < 4; i++) s = registerPlay(s, c);
    s = nextQuestion(selectAnswer(s, c, 'B'), c);
    expect(currentQuestion(s, c)?.questionId).toBe('q2');
    expect(replaysLeftCurrent(s, c)).toBe(3);
    expect(canPlayCurrent(s, c)).toBe(true);
  });

  it('giới hạn lấy từ tham số, không cố định trong hàm', () => {
    let s = start(c);
    for (let i = 0; i < 2; i++) s = registerPlay(s, c, 1);
    expect(canPlayCurrent(s, c, 1)).toBe(false);
  });
});

describe('trả lời và giải thích', () => {
  const c = clip([q('q1', 'B'), q('q2', 'C')]);

  it('đáp án khóa lại, đổi ý không được', () => {
    let s = selectAnswer(start(c), c, 'A');
    expect(s.answers).toEqual({ q1: 'A' });
    s = selectAnswer(s, c, 'B');
    expect(s.answers).toEqual({ q1: 'A' });
  });

  it('chỉ sang câu sau khi đã trả lời; câu cuối giữ nguyên', () => {
    const s0 = start(c);
    expect(nextQuestion(s0, c)).toBe(s0);
    const s1 = nextQuestion(selectAnswer(s0, c, 'B'), c);
    expect(s1.index).toBe(1);
    const s2 = selectAnswer(s1, c, 'C');
    expect(nextQuestion(s2, c)).toBe(s2);
  });

  it('giải thích hiện dù đúng hay sai và có đáp án đúng', () => {
    expect(feedbackFor(c.questions[0]!, 'B')).toEqual({ correct: true, correctAnswer: 'B', explanation: 'Giải thích' });
    expect(feedbackFor(c.questions[0]!, 'D')).toEqual({ correct: false, correctAnswer: 'B', explanation: 'Giải thích' });
    expect(feedbackFor(c.questions[0]!, undefined)).toBeNull();
  });

  it('trạng thái lựa chọn: chưa trả lời, đúng, sai, mờ', () => {
    expect(optionStates(c.questions[0]!, undefined)).toEqual(['idle', 'idle', 'idle', 'idle']);
    expect(optionStates(c.questions[0]!, 'B')).toEqual(['dimmed', 'correct', 'dimmed', 'dimmed']);
    expect(optionStates(c.questions[0]!, 'D')).toEqual(['dimmed', 'correct', 'dimmed', 'wrong']);
  });

  it('không có đáp án (server cũ): chỉ đánh dấu lựa chọn, không giải thích', () => {
    const noKey = clip([q('q1', null, null)]);
    expect(hasAnswerKey(noKey)).toBe(false);
    expect(feedbackFor(noKey.questions[0]!, 'A')).toBeNull();
    expect(optionStates(noKey.questions[0]!, 'A')).toEqual(['selected', 'dimmed', 'dimmed', 'dimmed']);
  });
});

describe('nộp bài', () => {
  const c = clip([q('q1', 'B'), q('q2', 'C'), q('q3', 'A')]);

  it('chưa trả lời hết thì chưa có body nộp', () => {
    expect(toSubmitInput(selectAnswer(start(c), c, 'B'), c)).toBeNull();
  });

  it('body nộp chỉ có đáp án thô theo thứ tự câu, kèm sessionId và giờ bắt đầu', () => {
    let s = start(c);
    s = nextQuestion(selectAnswer(s, c, 'B'), c);
    s = nextQuestion(selectAnswer(s, c, 'D'), c);
    s = selectAnswer(s, c, 'A');
    expect(isComplete(s, c)).toBe(true);
    expect(toSubmitInput(s, c)).toEqual({
      sessionId: 's1',
      clipId: 'c1',
      startedAt: '2026-12-10T01:00:00Z',
      answers: [
        { questionId: 'q1', selectedAnswer: 'B' },
        { questionId: 'q2', selectedAnswer: 'D' },
        { questionId: 'q3', selectedAnswer: 'A' },
      ],
    });
  });

  it('kết quả tạm tại máy: số câu đúng; thiếu đáp án đúng thì null', () => {
    const answers = [
      { questionId: 'q1', selectedAnswer: 'B' as const },
      { questionId: 'q2', selectedAnswer: 'D' as const },
      { questionId: 'q3', selectedAnswer: 'A' as const },
    ];
    expect(provisionalScore(c, answers)).toEqual({ correct: 2, total: 3 });
    expect(provisionalScore(clip([q('q1', null, null)]), answers)).toBeNull();
  });

  it('đổi tốc độ giữ nguyên các trạng thái khác', () => {
    const s = start(c);
    expect(setRate(s, 1.5)).toEqual({ ...s, rate: 1.5 });
    expect(setRate(s, 1)).toBe(s);
  });
});

describe('chọn rồi kiểm tra', () => {
  const c = clip([q('q1'), q('q2')]);
  it('đổi lựa chọn được tới khi kiểm tra, rồi khóa', () => {
    let s = chooseOption(start(c), c, 'A');
    s = chooseOption(s, c, 'C');
    expect(currentChoice(s, c)).toBe('C');
    expect(isAnswered(s, c.questions[0]!)).toBe(false);
    s = checkAnswer(s, c);
    expect(isAnswered(s, c.questions[0]!)).toBe(true);
    s = chooseOption(s, c, 'D');
    expect(currentChoice(s, c)).toBe('C');
  });
  it('chưa chọn thì Kiểm tra không làm gì', () => {
    const s = start(c);
    expect(checkAnswer(s, c)).toBe(s);
  });
  it('chưa kiểm tra thì chỉ tô lựa chọn, chưa lộ đúng sai', () => {
    expect(optionStates(c.questions[0]!, 'D', false)).toEqual(['idle', 'idle', 'idle', 'selected']);
  });
});
