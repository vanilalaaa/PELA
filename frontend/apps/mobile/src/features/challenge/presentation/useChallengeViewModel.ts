import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useUseCases } from '../../../app/UseCasesContext';
import { useOnlineStatus } from '../../../app/hooks/useOnlineStatus';
import { useSession } from '../../../app/session/sessionStore';
import { createSingleFlight } from '../../../core/ui/logic/singleFlight';
import { currentQuestion, judge, slotCount, type ChallengeOpenError } from '../application/challengeSession';
import { ChallengeOpenFailure, type SubmitOutcome } from '../application/challengeUseCases';
import type { ChallengeAnswer, ChallengeQuestion, ChallengeSession, ChallengeType, ReviewWord } from '../application/types';

export type Selection = { kind: 'option'; value: string } | { kind: 'letters'; picked: number[] };

export interface ChallengeFeedback {
  item: ChallengeQuestion;
  answer: string;
  correct: boolean;
}

/** ViewModel phiên Thử thách (36, UC-08/09). Chấm tạm và lưu tiến độ ở application; sao và streak do server trả. */
export function useChallengeViewModel(type: ChallengeType) {
  const { challenge, audio } = useUseCases();
  const userId = useSession((s) => s.me?.userId ?? null);
  const online = useOnlineStatus();
  const [session, setSession] = useState<ChallengeSession | null>(null);
  const [answers, setAnswers] = useState<ChallengeAnswer[]>([]);
  const [savedReview, setSavedReview] = useState<ReviewWord[]>([]);
  const [error, setError] = useState<ChallengeOpenError | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [feedback, setFeedback] = useState<ChallengeFeedback | null>(null);
  const [outcome, setOutcome] = useState<SubmitOutcome | null>(null);
  const [submitFailed, setSubmitFailed] = useState(false);
  const [expired, setExpired] = useState(false);
  const [incomplete, setIncomplete] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const [rate, setRate] = useState(1);
  const [singleFlight] = useState(createSingleFlight);
  const onlineRef = useRef(online);
  onlineRef.current = online;

  const load = useCallback(async () => {
    if (!userId) return;
    setError(null);
    setSession(null);
    setFeedback(null);
    setOutcome(null);
    setSubmitFailed(false);
    setExpired(false);
    setIncomplete(false);
    try {
      const opened = await challenge.open(userId, type, onlineRef.current);
      setAnswers(opened.answers);
      setSavedReview(opened.review);
      setSession(opened.session);
    } catch (e) {
      setError(e instanceof ChallengeOpenFailure ? e.kind : 'unknown');
    }
  }, [challenge, type, userId]);

  useEffect(() => {
    void load();
  }, [load]);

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

  // Đang xem bảng đúng/sai thì giữ nguyên câu vừa trả lời.
  const item = feedback?.item ?? (session && session.status !== 'completed' ? currentQuestion(session, answers) : null);
  const itemId = item?.itemId ?? null;
  useEffect(() => {
    audio.stop();
    setAudioError(false);
    setSelection(null);
  }, [audio, itemId]);

  const submit = useCallback(
    (all: ChallengeAnswer[]) =>
      singleFlight(async () => {
        if (!session) return;
        setSubmitFailed(false);
        try {
          if (userId) setOutcome(await challenge.submit(userId, session.sessionId, all, onlineRef.current));
        } catch (e) {
          // 404: phiên không còn trên server, gửi lại cũng vô ích; mở phiên mới.
          const err = e as { status?: number; code?: string } | null;
          if (err?.status === 404) setExpired(true);
          // 422 CHALLENGE_INCOMPLETE: server thấy còn câu chưa trả lời; gửi lại cũng bị từ chối, nên làm lại phiên.
          else if (err?.status === 422 && err.code === 'CHALLENGE_INCOMPLETE') setIncomplete(true);
          else setSubmitFailed(true);
        }
      }),
    [challenge, session, singleFlight, userId],
  );

  // Trả lời hết (kể cả mở lại phiên đã đủ câu nhưng chưa nộp) thì nộp một lần.
  const finished = session !== null && session.status !== 'completed' && !feedback && currentQuestion(session, answers) === null;
  useEffect(() => {
    if (finished && !outcome && !submitFailed && !expired && !incomplete) void submit(answers);
  }, [finished, outcome, submitFailed, expired, incomplete, submit, answers]);

  // Bài chờ được đồng bộ trong lúc đang xem kết quả: thay số tạm bằng số server.
  useEffect(
    () =>
      challenge.onSynced((result) => {
        if (result.sessionId === session?.sessionId) setOutcome({ kind: 'graded', result });
      }),
    [challenge, session?.sessionId],
  );

  // Đồng bộ nền bị từ chối (404 / 422): bỏ trạng thái "chờ đồng bộ" và hiện thông báo kèm nút làm lại phiên.
  useEffect(
    () =>
      challenge.onRejected((id, reason) => {
        if (id !== session?.sessionId) return;
        setOutcome(null);
        setSubmitFailed(false);
        if (reason === 'gone') setExpired(true);
        else setIncomplete(true);
      }),
    [challenge, session?.sessionId],
  );

  const answerText = (): string | null => {
    if (!selection || !item) return null;
    if (selection.kind === 'option') return selection.value;
    return selection.picked.length >= slotCount(item) ? selection.picked.map((i) => item.options[i] ?? '').join('') : null;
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

  const position = item && session ? session.items.findIndex((i) => i.itemId === item.itemId) + 1 : 0;

  return {
    session,
    item,
    error,
    online,
    feedback,
    selection,
    answers,
    savedReview,
    outcome,
    submitFailed,
    expired,
    incomplete,
    playing,
    audioError,
    rate,
    position,
    progress: session && session.totalCount > 0 ? answers.length / session.totalCount : 0,
    canCheck: answerText() !== null,
    retry: () => void load(),
    retrySubmit: () => void submit(answers),
    restartExpired: async () => {
      await challenge.restart();
      await load();
    },
    syncNow: () => (userId ? void challenge.syncPending(userId).catch(() => undefined) : undefined),
    select: setSelection,
    setRate: (r: number) => {
      setRate(r);
      if (item?.audioUrl) void play(item.audioUrl, r);
    },
    play,
    check: () => {
      const text = answerText();
      if (!session || !item || text === null || feedback) return;
      audio.stop();
      const next = [...answers, { itemId: item.itemId, answer: text, answeredAt: new Date().toISOString() }];
      const correct = judge(item, text);
      if (correct !== null) setFeedback({ item, answer: text, correct });
      setAnswers(next);
      if (userId) void challenge.saveProgress(userId, session.sessionId, next);
    },
    continueAfterFeedback: () => setFeedback(null),
    leave: () => audio.stop(),
  };
}
