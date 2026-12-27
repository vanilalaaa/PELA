import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useUseCases } from '../../../app/UseCasesContext';
import { useSession } from '../../../app/session/sessionStore';
import { useOnlineStatus } from '../../../app/hooks/useOnlineStatus';
import { createSingleFlight } from '../../../core/ui/logic/singleFlight';
import { answer, isLast, next, type FinalTestProgress } from '../application/finalTestProgress';
import { finalTestLoadError, finalTestStartError, isConflict, type FinalTestLoadError, type FinalTestStartError } from '../application/finalTestUseCases';
import type { FinalTestResult, FinalTestStatus } from '../application/types';

type LoadError = 'offline' | 'network' | 'unknown';
const errKind = (e: unknown): LoadError => ((e as { status?: number } | null)?.status === 0 ? 'network' : 'unknown');
type IntroLoadError = 'offline' | FinalTestLoadError;

/** ViewModel 25 Intro: trạng thái lượt (server), lượt dở trên máy, bắt đầu (cần mạng, FLOW-13). */
export function useFinalTestIntroViewModel(topicId: string) {
  const { finalTest } = useUseCases();
  const userId = useSession((s) => s.me?.userId ?? null);
  const online = useOnlineStatus();
  const [status, setStatus] = useState<FinalTestStatus | null>(null);
  const [resumeAvailable, setResumeAvailable] = useState(false);
  const [error, setError] = useState<IntroLoadError | null>(null);
  const [startError, setStartError] = useState<FinalTestStartError | null>(null);
  const [busy, setBusy] = useState(false);
  const [singleFlight] = useState(createSingleFlight);

  const load = useCallback(async () => {
    if (!userId) return;
    setError(null);
    setResumeAvailable((await finalTest.resume(userId, topicId)) !== null);
    if (!online) {
      setError('offline');
      return;
    }
    try {
      setStatus(await finalTest.getStatus(topicId));
    } catch (e) {
      setError(finalTestLoadError(e));
    }
  }, [finalTest, userId, topicId, online]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  return {
    status,
    error,
    online,
    resumeAvailable,
    busy,
    startError,
    attemptsLeft: status ? finalTest.attemptsLeft(status) : 0,
    retry: () => void load(),
    start: (onStarted: () => void) =>
      singleFlight(async () => {
        if (!userId) return;
        setBusy(true);
        setStartError(null);
        try {
          await finalTest.start(userId, topicId);
          onStarted();
        } catch (e) {
          setStartError(finalTestStartError(e));
          void load();
        } finally {
          setBusy(false);
        }
      }),
  };
}

export type FtSelection = { kind: 'option'; value: string } | { kind: 'letters'; picked: number[] };

/** ViewModel màn câu hỏi (GAP-4): không báo đúng/sai, không quay lại, lưu sau mỗi câu, nộp cần mạng. */
export function useFinalTestSessionViewModel(topicId: string, onResult: (r: FinalTestResult) => void, onConflict: (s: FinalTestStatus | null) => void) {
  const { finalTest, audio } = useUseCases();
  const userId = useSession((s) => s.me?.userId ?? null);
  const online = useOnlineStatus();
  const [progress, setProgress] = useState<FinalTestProgress | null>(null);
  const [missing, setMissing] = useState(false);
  const [selection, setSelection] = useState<FtSelection | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<'offline' | 'network' | 'unknown' | null>(null);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const [audioError, setAudioError] = useState(false);
  const [singleFlight] = useState(createSingleFlight);
  const [topicName, setTopicName] = useState('');

  // Tên Topic chỉ để làm nhãn ngữ cảnh: lỗi hoặc offline thì bỏ qua, nhãn rút gọn.
  useEffect(() => {
    void finalTest.getStatus(topicId).then((s) => setTopicName(s.topicName), () => undefined);
  }, [finalTest, topicId]);

  useEffect(() => {
    if (!userId) return;
    void finalTest.resume(userId, topicId).then((p) => (p ? setProgress(p) : setMissing(true)));
  }, [finalTest, userId, topicId]);

  useEffect(() => audio.subscribe(setPlaying), [audio]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s !== 'active' && audio.stop());
    return () => {
      sub.remove();
      audio.stop();
    };
  }, [audio]);

  const question = progress ? progress.paper.questions[progress.index] ?? null : null;
  const qid = question?.questionId ?? null;
  // Sang câu khác: dừng audio, nạp lại lựa chọn đã lưu của câu đó (nếu có).
  useEffect(() => {
    audio.stop();
    setAudioError(false);
    const saved = qid && progress ? progress.answers[qid] : undefined;
    setSelection(saved && question?.type !== 'spelling' ? { kind: 'option', value: saved.answer } : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qid]);

  const answerText = (): string | null => {
    if (!selection || !question) return null;
    if (selection.kind === 'option') return selection.value;
    const len = question.answerLength ?? 0;
    return selection.picked.length >= len ? selection.picked.map((i) => question.options[i] ?? '').join('') : null;
  };

  const commit = (): FinalTestProgress | null => {
    const a = answerText();
    if (!progress || !question || a === null) return null;
    const p = answer(progress, question.questionId, a, new Date().toISOString());
    return p;
  };

  const submit = (p: FinalTestProgress) =>
    singleFlight(async () => {
      if (!userId) return;
      if (!online) {
        setSubmitError('offline');
        return;
      }
      setSubmitting(true);
      setSubmitError(null);
      audio.stop();
      try {
        onResult(await finalTest.submit(userId, p));
      } catch (e) {
        if (isConflict(e)) {
          onConflict(await finalTest.getStatus(topicId).catch(() => null));
        } else setSubmitError(errKind(e));
      } finally {
        setSubmitting(false);
      }
    });

  return {
    progress,
    topicName,
    missing,
    question,
    selection,
    online,
    submitting,
    submitError,
    playing,
    rate,
    audioError,
    number: progress ? { n: progress.index + 1, total: progress.paper.questions.length } : { n: 0, total: 0 },
    isLast: progress ? isLast(progress) : false,
    canNext: answerText() !== null,
    select: setSelection,
    play: async (url: string | null, r = rate) => {
      if (!url) return;
      setAudioError(false);
      try {
        await audio.play(url, r);
      } catch {
        setAudioError(true);
      }
    },
    setRate: (r: number) => setRate(r),
    next: () => {
      const p = commit();
      if (!p || !userId) return;
      const moved = next(p);
      setProgress(moved);
      void finalTest.saveProgress(userId, moved);
    },
    /** Câu cuối: lưu đáp án rồi nộp (sau khi người học xác nhận). */
    submit: () => {
      const p = commit() ?? progress;
      if (!p || !userId) return;
      setProgress(p);
      void finalTest.saveProgress(userId, p);
      void submit(p);
    },
    leave: () => audio.stop(),
  };
}
