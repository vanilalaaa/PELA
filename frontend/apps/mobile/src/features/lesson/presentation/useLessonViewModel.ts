import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useUseCases } from '../../../app/UseCasesContext';
import { useSession } from '../../../app/session/sessionStore';
import { useOnlineStatus } from '../../../app/hooks/useOnlineStatus';
import { createSingleFlight } from '../../../core/ui/logic/singleFlight';
import { LessonOpenError, type FinishedLesson, type OpenError } from '../application/lessonUseCases';
import {
  answerCurrent,
  completeCard,
  currentItem,
  isFinished,
  progress as progressOf,
  type AnswerOutcome,
  type LessonSessionState,
} from '../application/lessonSession';
import { lessonExplanation, type ExplanationLine } from '../application/explanation';
import { questionNumber, spellingState } from '../application/lessonView';
import type { LessonContent, LessonItem, LessonQuestionItem } from '../application/types';

export type Selection =
  | { kind: 'option'; value: string }
  /** Ghép chữ: chỉ số chữ cái đã chọn theo thứ tự. */
  | { kind: 'letters'; picked: number[] };

export interface Feedback {
  item: LessonQuestionItem;
  answer: string;
  outcome: AnswerOutcome;
  /** Lời giải thích (API-62), ghép từ `wordInfo` theo loại câu và đúng/sai. */
  explanation: ExplanationLine[];
}

/**
 * ViewModel phiên học (18–23, UC-06). Logic hàng đợi, chấm tạm và nộp nằm ở application; VM giữ lựa chọn đang
 * làm, sheet đúng/sai, audio và lưu tiến độ sau mỗi bước (Lesson.Practice.Resume).
 */
export function useLessonViewModel(lessonId: string, onFinished: (content: LessonContent, result: FinishedLesson) => void) {
  const { lesson, audio } = useUseCases();
  const userId = useSession((s) => s.me?.userId ?? null);
  const online = useOnlineStatus();
  const [content, setContent] = useState<LessonContent | null>(null);
  const [session, setSession] = useState<LessonSessionState | null>(null);
  const [phase, setPhase] = useState<'loading' | 'intro' | 'learn' | 'finishing'>('loading');
  const [error, setError] = useState<OpenError | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [playing, setPlaying] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const [rate, setRate] = useState(1);
  const [singleFlight] = useState(createSingleFlight);
  const finishedRef = useRef(onFinished);
  finishedRef.current = onFinished;
  // Trạng thái sau khi chấm, áp dụng khi đóng sheet (màn giữ câu đang xem đáp án).
  const pendingRef = useRef<LessonSessionState | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    setError(null);
    setPhase('loading');
    // Nạp lại bài thì bỏ sheet và trạng thái chờ của lần trước (tránh hiện đáp án câu cũ trên câu mới).
    setFeedback(null);
    pendingRef.current = null;
    try {
      const opened = await lesson.open(userId, lessonId, online);
      setContent(opened.content);
      setSession(opened.session);
      // Bài mới thì hiện 18 Intro; học tiếp thì vào thẳng mục đang làm.
      setPhase(opened.resumed ? 'learn' : 'intro');
    } catch (e) {
      setError(e instanceof LessonOpenError ? e.kind : 'unknown');
    }
    // online chỉ đọc lúc mở; đổi mạng giữa chừng không tải lại bài.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson, lessonId, userId]);

  useEffect(() => {
    void load();
  }, [load]);

  // Audio: theo dõi trạng thái phát; dừng khi rời màn hoặc app chạy nền.
  useEffect(() => audio.subscribe(setPlaying), [audio]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') audio.stop();
    });
    return () => {
      sub.remove();
      audio.stop();
    };
  }, [audio]);

  const item: LessonItem | null = session && content ? currentItem(session, content) : null;
  // Sang mục mới thì dừng audio và bỏ lựa chọn cũ.
  const itemId = item?.itemId ?? null;
  useEffect(() => {
    audio.stop();
    setAudioError(false);
    setSelection(null);
  }, [audio, itemId]);

  const persist = (next: LessonSessionState) => {
    setSession(next);
    if (userId) void lesson.saveProgress(userId, next);
  };

  const finish = (state: LessonSessionState) =>
    singleFlight(async () => {
      if (!userId || !content) return;
      setPhase('finishing');
      audio.stop();
      const result = await lesson.finish(userId, content, state, online);
      finishedRef.current(content, result);
    });

  const advance = (next: LessonSessionState) => {
    persist(next);
    if (isFinished(next)) void finish(next);
  };

  const answerText = (): string | null => {
    if (!selection || !item || item.kind !== 'question') return null;
    if (selection.kind === 'option') return selection.value;
    const s = spellingState(item, selection.picked);
    return s.full ? s.word : null;
  };

  const play = async (url: string | null, r = rate) => {
    if (!url) return;
    setAudioError(false);
    try {
      await audio.play(url, r);
    } catch {
      setAudioError(true);
    }
  };

  return {
    phase,
    error,
    online,
    content,
    item,
    feedback,
    selection,
    playing,
    audioError,
    rate,
    progress: session && content ? progressOf(session, content) : 0,
    number: session && content ? questionNumber(session, content) : { n: 0, total: 0 },
    canCheck: answerText() !== null,
    retry: () => void load(),
    start: () => setPhase('learn'),
    select: setSelection,
    setRate: (r: number) => {
      setRate(r);
      if (item?.kind === 'question' && item.audioUrl) void play(item.audioUrl, r);
    },
    play,
    stopAudio: () => audio.stop(),
    nextCard: () => {
      if (!session || item?.kind !== 'card') return;
      advance(completeCard(session));
    },
    check: () => {
      const answer = answerText();
      if (!session || !content || answer === null || item?.kind !== 'question') return;
      audio.stop();
      const r = answerCurrent(session, content, answer, new Date().toISOString());
      // Lưu ngay đáp án thô; mục kế tiếp hiện sau khi đóng sheet.
      if (userId) void lesson.saveProgress(userId, r.state);
      setFeedback({ item, answer, outcome: r.outcome, explanation: lessonExplanation(item, r.outcome.kind === 'correct', answer) });
      pendingRef.current = r.state;
    },
    continueAfterFeedback: () => {
      setFeedback(null);
      if (pendingRef.current) advance(pendingRef.current);
      pendingRef.current = null;
    },
    /** Thoát giữa bài: tiến độ đã lưu sau mỗi bước. */
    leave: () => audio.stop(),
  };
}
