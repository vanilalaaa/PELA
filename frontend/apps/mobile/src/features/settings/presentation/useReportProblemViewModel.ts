import { useCallback, useState } from 'react';
import { useOnlineStatus } from '../../../app/hooks/useOnlineStatus';
import { useSession } from '../../../app/session/sessionStore';
import { useUseCases } from '../../../app/UseCasesContext';
import { APP_VERSION, deviceContext } from '../../../app/appInfo';
import { REPORT_MESSAGE_MAX } from '../application/settingsUseCases';
import { canSubmitReport } from '../application/reportForm';
import type { AppReportCategory } from '../application/types';

type Phase = 'idle' | 'sending' | 'sent' | 'queued' | 'failed';

/**
 * ViewModel báo lỗi ứng dụng (UC-31, GAP-3): loại + nội dung ≤ 1.000 ký tự, ngữ cảnh tự đính kèm. Mất mạng thì xếp hàng
 * gửi sau (A2) với cùng `reportId`. Nguồn luôn là `settings` (lắc máy để sau).
 */
export function useReportProblemViewModel(params: { questionId?: string; clipId?: string } | undefined) {
  const { settings } = useUseCases();
  const online = useOnlineStatus();
  const userId = useSession((s) => s.me?.userId ?? null);
  const [reportId] = useState(() => settings.newReportId());
  const [category, setCategory] = useState<AppReportCategory | null>(null);
  const [message, setMessage] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');

  const canSubmit = canSubmitReport(category, message, REPORT_MESSAGE_MAX) && !!userId && phase !== 'sending';

  const submit = useCallback(() => {
    if (!category || !userId || !canSubmit) return;
    setPhase('sending');
    settings
      .submitReport(userId, {
        reportId,
        category,
        message: message.trim(),
        source: 'settings',
        context: { screen: 'Settings', appVersion: APP_VERSION, ...deviceContext() },
        questionId: params?.questionId ?? null,
        clipId: params?.clipId ?? null,
      })
      .then(
        (outcome) => setPhase(outcome),
        () => setPhase('failed'),
      );
  }, [settings, userId, reportId, category, message, canSubmit, params?.questionId, params?.clipId]);

  return { category, setCategory, message, setMessage, phase, canSubmit, offline: !online, submit };
}
