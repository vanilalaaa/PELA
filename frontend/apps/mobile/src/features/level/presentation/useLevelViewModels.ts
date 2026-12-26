import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, AppState } from 'react-native';
import { useTranslation } from 'react-i18next';
import { onlineManager } from '@tanstack/react-query';
import { useUseCases } from '../../../app/UseCasesContext';
import { useRefreshOnFocus } from '../../../app/hooks/useRefreshOnFocus';
import { useSession } from '../../../app/session/sessionStore';
import { useOnlineStatus } from '../../../app/hooks/useOnlineStatus';
import { resetSnapshotResources } from '../../../app/hooks/useSnapshotResource';
import { createSingleFlight } from '../../../core/ui/logic/singleFlight';
import { markDataChanged } from '../../../core/application/autoRefresh';
import { isWarning, remainingMs } from '../../../core/application/countdown';
import type { CefrLevel } from '../../../domain/types';
import { canStartLevelUp, inCooldown, isConflict, isCooldown, pickTarget, sortedOptions, startErrorOf, startGoal, type StartError } from '../application/levelUseCases';
import { choose, currentQuestion, isLast, next, type LevelUpProgress } from '../application/levelUpProgress';
import type { LevelOverview, LevelUpResult } from '../application/types';

type LoadError = 'offline' | 'network' | 'unknown';
const errKind = (e: unknown): LoadError => ((e as { status?: number } | null)?.status === 0 ? 'network' : 'unknown');

/** ViewModel 47 Đổi cấp + 47b: tổng quan (server), lượt dở trên máy, xuống cấp, bắt đầu thi (cần mạng, PRE-2). */
export function useChangeLevelViewModel() {
  const { level } = useUseCases();
  const userId = useSession((s) => s.me?.userId ?? null);
  const online = useOnlineStatus();
  const [overview, setOverview] = useState<LevelOverview | null>(null);
  const [error, setError] = useState<LoadError | null>(null);
  const [target, setTarget] = useState<CefrLevel | null>(null);
  const [busy, setBusy] = useState<'start' | 'down' | null>(null);
  const [actionError, setActionError] = useState<StartError | null>(null);
  const [localInProgress, setLocalInProgress] = useState<CefrLevel | null>(null);
  const [singleFlight] = useState(createSingleFlight);

  // Đã có tổng quan thì màn vẫn hiện nó khi tải lại lỗi (màn chỉ hiện lỗi khi chưa có `overview`).
  const load = useCallback(async (): Promise<boolean> => {
    setError(null);
    const local = userId ? await level.resume(userId) : null;
    setLocalInProgress(local?.test.targetLevel ?? null);
    if (!onlineManager.isOnline()) {
      setError('offline');
      return false;
    }
    try {
      const o = await level.getOverview();
      setOverview(o);
      setTarget((t) => pickTarget(t, o));
      return true;
    } catch (e) {
      setError(errKind(e));
      return false;
    }
  }, [level, userId]);

  const { refresh } = useRefreshOnFocus(load);

  const inProgressTarget = overview?.inProgress?.targetLevel ?? localInProgress;
  const run = (onStarted: () => void, goal: CefrLevel | null) =>
    singleFlight(async () => {
      if (!userId || !goal) return;
      setBusy('start');
      setActionError(null);
      try {
        await level.start(userId, goal);
        // Có lượt đang làm dở: quay lại màn trong khoảng giới hạn vẫn tải lại để biết lượt này.
        markDataChanged();
        onStarted();
      } catch (e) {
        if (isCooldown(e)) {
          void load();
          return;
        }
        const err = startErrorOf(e);
        // Cấp vừa đổi ở nơi khác: tải lại tùy chọn để danh sách đúng cấp mới.
        if (err.kind === 'staleTarget') void load();
        setActionError(err);
      } finally {
        setBusy(null);
      }
    });
  return {
    overview,
    error,
    online,
    target,
    setTarget,
    busy,
    actionError,
    options: overview ? sortedOptions(overview) : [],
    direction: overview && target ? overview.options.find((o) => o.cefrLevel === target)?.direction ?? null : null,
    cooldown: overview ? inCooldown(overview) : false,
    inProgressTarget,
    canStart: overview ? canStartLevelUp(overview) || inProgressTarget !== null : false,
    retry: () => void refresh(),
    start: (onStarted: () => void, explicit?: CefrLevel) => run(onStarted, startGoal({ inProgressTarget, explicit, target })),
    /** "Làm tiếp" của `LEVEL_UP_CONFLICT`: mở lượt dở của đúng cấp server báo. */
    resumeAt: (onStarted: () => void, level: CefrLevel) => run(onStarted, startGoal({ inProgressTarget, explicit: level, target, resume: true })),
    moveDown: (onDone: () => void) =>
      singleFlight(async () => {
        if (!target) return;
        setBusy('down');
        setActionError(null);
        try {
          await level.moveDown(target);
          resetSnapshotResources();
          onDone();
        } catch (e) {
          setActionError({ kind: errKind(e) === 'network' ? 'network' : 'unknown' });
        } finally {
          setBusy(null);
        }
      }),
  };
}

export type SubmitState =
  | { kind: 'idle' }
  | { kind: 'submitting' }
  | { kind: 'error'; network: boolean }
  | { kind: 'waitingNetwork' }
  | { kind: 'timedOut' };

const now = () => Date.now();
const TIMEOUT_NOTICE_MS = 1500;

/**
 * ViewModel 47c (UC-25): không quay lại câu, lưu sau mỗi thao tác, đồng hồ theo deadline server; hết giờ tự nộp,
 * câu chưa làm tính sai (E2); hết giờ khi offline thì nộp khi có mạng; 409 thì về 47.
 */
export function useLevelUpTestViewModel(onDone: (r: LevelUpResult) => void, onConflict: () => void) {
  const { t } = useTranslation();
  const { level } = useUseCases();
  const userId = useSession((s) => s.me?.userId ?? null);
  const online = useOnlineStatus();
  const [progress, setProgress] = useState<LevelUpProgress | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [submit, setSubmit] = useState<SubmitState>({ kind: 'idle' });
  const submittingRef = useRef(false);
  const warnedRef = useRef(false);
  const progressRef = useRef<LevelUpProgress | null>(null);
  const latest = useRef({ onDone, onConflict, t });
  useEffect(() => {
    progressRef.current = progress;
    latest.current = { onDone, onConflict, t };
  });

  useEffect(() => {
    if (!userId) return;
    void level.resume(userId).then((p) => (p ? setProgress(p) : latest.current.onConflict()));
  }, [level, userId]);

  const doSubmit = useCallback(
    async (timedOut: boolean) => {
      const p = progressRef.current;
      if (!p || !userId || submittingRef.current) return;
      if (!onlineManager.isOnline()) {
        setSubmit(timedOut ? { kind: 'waitingNetwork' } : { kind: 'error', network: true });
        return;
      }
      submittingRef.current = true;
      setSubmit({ kind: 'submitting' });
      try {
        const r = await level.submit(userId, p);
        resetSnapshotResources();
        if (timedOut) {
          setSubmit({ kind: 'timedOut' });
          AccessibilityInfo.announceForAccessibility(latest.current.t('level.test.timeUpSubmitted'));
          setTimeout(() => latest.current.onDone(r), TIMEOUT_NOTICE_MS);
        } else latest.current.onDone(r);
      } catch (e) {
        submittingRef.current = false;
        if (isConflict(e)) {
          latest.current.onConflict();
          return;
        }
        const network = (e as { status?: number } | null)?.status === 0;
        setSubmit(timedOut && network ? { kind: 'waitingNetwork' } : { kind: 'error', network });
      }
    },
    [level, userId],
  );

  useEffect(() => {
    if (!progress) return undefined;
    const tick = () => {
      const left = remainingMs(progress.test.deadline, progress.offsetMs, now());
      setRemaining(left);
      if (isWarning(left) && !warnedRef.current) {
        warnedRef.current = true;
        AccessibilityInfo.announceForAccessibility(latest.current.t('level.test.oneMinuteLeft'));
      }
      if (left <= 0) void doSubmit(true);
    };
    tick();
    const id = setInterval(tick, 1000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && tick());
    return () => {
      clearInterval(id);
      sub.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progress?.test.attemptId, doSubmit]);

  useEffect(() => {
    if (online && submit.kind === 'waitingNetwork') void doSubmit(true);
  }, [online, submit.kind, doSubmit]);

  const update = (p: LevelUpProgress) => {
    setProgress(p);
    if (userId) void level.saveProgress(userId, p);
  };
  const q = progress ? currentQuestion(progress) : null;
  const expired = remaining !== null && remaining <= 0;
  const locked = expired || submit.kind === 'submitting' || submit.kind === 'timedOut';
  const selected = progress && q ? progress.answers[q.questionId] : undefined;

  return {
    progress,
    question: q,
    index: progress?.index ?? 0,
    total: progress?.test.questions.length ?? 0,
    selected,
    remaining,
    warning: remaining !== null && isWarning(remaining),
    last: progress ? isLast(progress) : false,
    canNext: selected !== undefined && !locked,
    locked,
    submit,
    online,
    choose: (i: number) => progress && !locked && update(choose(progress, i)),
    next: () => progress && !locked && update(next(progress)),
    submitNow: () => void doSubmit(false),
  };
}
