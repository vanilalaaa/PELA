import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useUseCases } from '../../../app/UseCasesContext';
import { useOnlineStatus } from '../../../app/hooks/useOnlineStatus';
import { useSession } from '../../../app/session/sessionStore';
import { createSingleFlight } from '../../../core/ui/logic/singleFlight';
import {
  ListeningOpenError,
  advanceElapsed,
  canPlayCurrent,
  checkAnswer,
  chooseOption,
  currentChoice,
  currentQuestion,
  feedbackFor,
  hasAnswerKey,
  isAnswered,
  isComplete,
  isLastQuestion,
  nextQuestion,
  onPlaybackEnded,
  onPlaybackFailed,
  optionStates,
  playbackFraction,
  pressPlay,
  registerPlay,
  replaysLeftCurrent,
  setRate as setSessionRate,
  toListeningError,
  toSubmitInput,
} from '../application';
import type {
  AnswerLetter,
  ListeningClip,
  ListeningError,
  ListeningSessionState,
  PlaybackPhase,
  PlaybackRate,
  SubmitOutcome,
} from '../application';

export type SessionLoad = { kind: 'loading' } | { kind: 'ready' } | { kind: 'error'; error: ListeningError | { kind: 'offline' } };

/**
 * ViewModel phiên nghe (38, 38c, 38d, UC-11). Luồng mỗi câu: nghe (tối đa 3 lần nghe lại) → chọn → Kiểm tra → giải
 * thích → Tiếp tục; câu cuối nộp cả bài. Logic nằm ở application; VM chỉ nối trình phát và điều hướng.
 */
export function useListeningSessionViewModel(clipId: string, onSubmitted: (clip: ListeningClip, sessionId: string, outcome: SubmitOutcome) => void) {
  const { listening, audio } = useUseCases();
  const userId = useSession((s) => s.me?.userId ?? null);
  const online = useOnlineStatus();
  const [load, setLoad] = useState<SessionLoad>({ kind: 'loading' });
  const [clip, setClip] = useState<ListeningClip | null>(null);
  const [session, setSession] = useState<ListeningSessionState | null>(null);
  const [phase, setPhase] = useState<PlaybackPhase>('idle');
  const [audioError, setAudioError] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [singleFlight] = useState(createSingleFlight);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const onSubmittedRef = useRef(onSubmitted);
  onSubmittedRef.current = onSubmitted;

  const open = useCallback(async () => {
    if (!userId) return;
    setLoad({ kind: 'loading' });
    try {
      const r = await listening.openClip(userId, clipId);
      setClip(r.data);
      setSession(listening.start(r.data));
      setLoad({ kind: 'ready' });
    } catch (e) {
      const err = e instanceof ListeningOpenError ? e.error : toListeningError(e);
      setLoad({ kind: 'error', error: err.kind === 'network' && !online ? { kind: 'offline' } : err });
    }
  }, [listening, userId, clipId, online]);

  useEffect(() => {
    void open();
    // Mở một lần cho mỗi bài; Thử lại gọi lại `open`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, clipId]);

  // Trình phát báo dừng mà người học không bấm tạm dừng nghĩa là đã phát hết.
  useEffect(() => audio.subscribe((playing) => (playing ? undefined : setPhase((p) => onPlaybackEnded(p)))), [audio]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') {
        audio.stop();
        setPhase((p) => (p === 'playing' ? 'idle' : p));
      }
    });
    return () => {
      sub.remove();
      audio.stop();
    };
  }, [audio]);

  // Trình phát chưa báo vị trí: thanh tiến độ ước lượng theo thời gian đã phát (xem playbackFraction).
  const rateRef = useRef(1);
  rateRef.current = session?.rate ?? 1;
  useEffect(() => {
    if (phase !== 'playing') return;
    const TICK = 250;
    const id = setInterval(() => setElapsedMs((e) => advanceElapsed(e, TICK, rateRef.current)), TICK);
    return () => clearInterval(id);
  }, [phase]);

  const question = clip && session ? currentQuestion(session, clip) : null;
  const questionId = question?.questionId ?? null;
  // Sang câu mới: dừng audio, bộ đếm nghe lại tính riêng theo câu (đã nằm trong state phiên).
  useEffect(() => {
    audio.stop();
    setPhase('idle');
    setAudioError(false);
    setElapsedMs(0);
  }, [audio, questionId]);

  const choice = clip && session ? currentChoice(session, clip) : undefined;
  const answered = !!(question && session && isAnswered(session, question));
  const feedback = question && answered ? feedbackFor(question, session!.answers[question.questionId]) : null;

  const press = useCallback(async () => {
    if (!clip || !session) return;
    const next = pressPlay(phaseRef.current, canPlayCurrent(session, clip));
    if (next.action === 'none') return;
    setPhase(next.phase);
    if (next.action === 'play') setElapsedMs(0);
    if (next.action === 'pause') return audio.pause();
    if (next.action === 'resume') return audio.resume();
    setAudioError(false);
    try {
      await audio.play(clip.audioUrl, session.rate);
      // Chỉ tính một lần phát khi trình phát đã chạy được: lỗi phát không làm mất lượt nghe lại.
      setSession((s) => (s ? registerPlay(s, clip) : s));
    } catch {
      setAudioError(true);
      setPhase(onPlaybackFailed());
    }
  }, [audio, clip, session]);

  const setRate = useCallback(
    (rate: number) => {
      audio.setRate(rate);
      setSession((s) => (s ? setSessionRate(s, rate as PlaybackRate) : s));
    },
    [audio],
  );

  const choose = (letter: AnswerLetter) => clip && setSession((s) => (s ? chooseOption(s, clip, letter) : s));
  const check = () => {
    if (!clip) return;
    audio.stop();
    setPhase('idle');
    setSession((s) => (s ? checkAnswer(s, clip) : s));
  };

  const submit = (state: ListeningSessionState) =>
    singleFlight(async () => {
      if (!userId || !clip) return;
      const input = toSubmitInput(state, clip);
      if (!input) return;
      setSubmitting(true);
      audio.stop();
      try {
        const outcome = await listening.submit(userId, clip, input, online);
        onSubmittedRef.current(clip, input.sessionId, outcome);
      } finally {
        setSubmitting(false);
      }
    });

  const next = () => {
    if (!clip || !session) return;
    if (isLastQuestion(session, clip)) {
      if (isComplete(session, clip)) void submit(session);
      return;
    }
    setSession(nextQuestion(session, clip));
  };

  return {
    load,
    retry: open,
    clip,
    question,
    index: session?.index ?? 0,
    total: clip?.questions.length ?? 0,
    rate: (session?.rate ?? 1) as PlaybackRate,
    phase,
    progress: playbackFraction(phase, elapsedMs, clip?.durationSec ?? null),
    transcript: clip?.transcript ?? [],
    audioError,
    replaysLeft: clip && session ? replaysLeftCurrent(session, clip) : 0,
    canPlay: clip && session ? canPlayCurrent(session, clip) : false,
    choice,
    answered,
    feedback,
    optionStates: question ? optionStates(question, choice, answered) : [],
    hasAnswerKey: clip ? hasAnswerKey(clip) : false,
    isLast: clip && session ? isLastQuestion(session, clip) : false,
    submitting,
    online,
    press,
    setRate,
    choose,
    check,
    next,
    leave: () => audio.stop(),
  };
}
