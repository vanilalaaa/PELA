import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { onlineManager } from '@tanstack/react-query';
import { useUseCases } from '../../../app/UseCasesContext';
import { useOnlineStatus } from '../../../app/hooks/useOnlineStatus';
import { useSession } from '../../../app/session/sessionStore';
import { markDataChanged } from '../../../core/application/autoRefresh';
import type { LoadError } from '../../../core/application/snapshot';
import { EMPTY_SURVEY_DRAFT, MAX_GOALS, isStepValid, toggleLimited, type SurveyDraft } from '../application/survey';
import { editedSurveyAnswers, isSurveyEdited, saveSurveyEdit, surveyEditForm, type SurveyEditForm } from '../application/surveyEdit';

type Status = 'loading' | 'ready' | LoadError;

/**
 * ViewModel Hồ sơ học tập (UC-02, Onboarding.Profile.Store): nạp câu trả lời đã lưu, sửa từng câu như khảo sát onboarding,
 * câu cuối bấm "Lưu" gửi lại `POST /onboarding/survey`. Cần mạng: offline thì hiện trạng thái như các màn cần mạng khác.
 * Lưu xong: ghi mục tiêu phút học vào config trên máy, kéo đồng bộ một lần, đánh dấu dữ liệu đã đổi (`saveSurveyEdit`).
 */
export function useSurveyEditViewModel(onSaved: () => void) {
  const { onboarding, sync } = useUseCases();
  const userId = useSession((s) => s.me?.userId ?? null);
  const online = useOnlineStatus();
  const [status, setStatus] = useState<Status>('loading');
  const [form, setForm] = useState<SurveyEditForm | null>(null);
  const [draft, setDraft] = useState<SurveyDraft>(EMPTY_SURVEY_DRAFT);
  const [index, setIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  // Chỉ đặt state sau khi tải xong (gọi được trong effect); "Thử lại" tự hiện trạng thái đang tải trước.
  const load = useCallback(async () => {
    try {
      const next = surveyEditForm(await onboarding.getSurveyAnswers());
      setForm(next);
      setDraft(next.initial);
      setIndex(0);
      setStatus('ready');
    } catch (e) {
      const code = (e as { code?: string } | null)?.code;
      setStatus(!onlineManager.isOnline() ? 'offline' : code === 'NETWORK_ERROR' || code === 'TIMEOUT' ? 'network' : 'unknown');
    }
  }, [onboarding]);

  // Lần đầu vào màn: tải. Đã tải được thì không tải lại, để giữ phần đang sửa.
  const loadedRef = useRef(false);
  const statusRef = useRef<Status>('loading');
  useEffect(() => {
    statusRef.current = status;
    if (status === 'ready') loadedRef.current = true;
  }, [status]);
  useFocusEffect(
    useCallback(() => {
      if (!loadedRef.current) void load();
    }, [load]),
  );
  // Đang báo mất mạng mà có mạng lại thì tải lại.
  useEffect(
    () =>
      onlineManager.subscribe((isOnline) => {
        if (isOnline && statusRef.current === 'offline') void load();
      }),
    [load],
  );

  const update = (patch: Partial<SurveyDraft>) => {
    setSaveFailed(false);
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const steps = form?.steps ?? [];
  const question = steps[index] ?? 0;
  const isLast = index === steps.length - 1;
  const canNext = form !== null && isStepValid(question, draft) && !saving;

  const save = async () => {
    if (!form || !userId) return;
    const answers = editedSurveyAnswers(form, draft);
    if (!answers) return;
    setSaving(true);
    setSaveFailed(false);
    try {
      await saveSurveyEdit(
        {
          submit: (a) => onboarding.updateSurvey(a),
          setLocalDailyGoal: (minutes) => sync.setLocalDailyGoal(userId, minutes),
          requestPull: () => sync.worker.request('manual'),
          markChanged: markDataChanged,
        },
        answers,
      );
      setSaving(false);
      onSaved();
    } catch {
      setSaving(false);
      setSaveFailed(true);
    }
  };

  return {
    status,
    retry: () => {
      setStatus('loading');
      void load();
    },
    draft,
    question,
    current: index + 1,
    total: steps.length,
    isLast,
    canNext,
    saving,
    saveFailed,
    offline: !online,
    edited: form !== null && isSurveyEdited(form.initial, draft),
    goalsFull: draft.learningGoals.length >= MAX_GOALS,
    setOccupation: (occupation: SurveyDraft['occupation']) => update({ occupation }),
    setOccupationOther: (occupationOther: string) => update({ occupationOther }),
    toggleGoal: (goal: SurveyDraft['learningGoals'][number]) => update({ learningGoals: toggleLimited(draft.learningGoals, goal, MAX_GOALS) }),
    toggleInterest: (interest: SurveyDraft['interests'][number]) => update({ interests: toggleLimited(draft.interests, interest) }),
    setDailyGoal: (dailyGoalMinutes: SurveyDraft['dailyGoalMinutes']) => update({ dailyGoalMinutes }),
    setLevel: (selfAssessedLevel: SurveyDraft['selfAssessedLevel']) => update({ selfAssessedLevel }),
    /** Câu sau; ở câu cuối thì lưu. */
    next: () => {
      if (!canNext) return;
      if (isLast) void save();
      else setIndex((i) => i + 1);
    },
    /** Lùi một câu. Trả false ở câu đầu để màn xử lý rời màn (hỏi bỏ thay đổi nếu đã sửa). */
    back: (): boolean => {
      if (index === 0 || saving) return index !== 0;
      setIndex((i) => i - 1);
      return true;
    },
  };
}
