import { useCallback, useState } from 'react';
import { useOnlineStatus } from '../../../app/hooks/useOnlineStatus';
import { useRemoteContent } from '../../../app/hooks/useRemoteContent';
import { useUseCases } from '../../../app/UseCasesContext';
import { localDate, pendingStreakLength, streakMode, weekDays, weekMonths, type StreakMode, type WeekDay } from '../application/streakUseCases';
import type { StreakStatus } from '../application/types';

export type RestoreError = 'offline' | 'unavailable' | 'limit' | 'failed';

/**
 * ViewModel 33/33c/33d Streak (UC-13, BR-11, BR-27). Mọi số do server tính; VM chỉ chọn kiểu hiển thị. Khôi phục cần mạng;
 * "Bắt đầu lại từ 0" chỉ đóng lời mời khôi phục (server không có thao tác này, chuỗi đã đứt sẵn).
 */
export function useStreakViewModel() {
  const { streak } = useUseCases();
  const online = useOnlineStatus();
  const [today] = useState(() => localDate(new Date()));
  const { state, retry } = useRemoteContent(async () => {
    const [status, ...histories] = await Promise.all([streak.getStreak(), ...weekMonths(today).map((m) => streak.getHistory(m))]);
    // Số streak đang chờ khôi phục (33d) chỉ để hiển thị: lỗi thì bỏ qua, màn vẫn dùng nhãn thay cho số.
    const pending =
      status.restore.available && status.restore.missedDate
        ? await pendingStreakLength(status.restore.missedDate, (m) => streak.getHistory(m)).catch(() => null)
        : null;
    return { status, days: histories.flatMap((h) => h.days), pending };
  });
  const [declined, setDeclined] = useState(false);
  const [justRestored, setJustRestored] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState<RestoreError | null>(null);

  const restore = useCallback(() => {
    if (restoring) return;
    if (!online) {
      setError('offline');
      return;
    }
    setError(null);
    setRestoring(true);
    streak.restoreStreak().then(
      () => {
        setRestoring(false);
        setJustRestored(true);
        retry();
      },
      (e: unknown) => {
        setRestoring(false);
        const code = (e as { code?: string } | null)?.code;
        setError(code === 'STREAK_RESTORE_NOT_AVAILABLE' ? 'unavailable' : code === 'STREAK_RESTORE_LIMIT_REACHED' ? 'limit' : 'failed');
        // Trạng thái server đã khác lúc mở màn: tải lại để hiển thị đúng.
        if (code === 'STREAK_RESTORE_NOT_AVAILABLE' || code === 'STREAK_RESTORE_LIMIT_REACHED') retry();
      },
    );
  }, [streak, online, restoring, retry]);

  const data = state.status === 'ready' ? state.data : null;
  const status: StreakStatus | null = data?.status ?? null;
  const baseMode: StreakMode | null = status ? streakMode(status) : null;
  // Đã từ chối khôi phục thì xem như chuỗi đã đứt.
  const mode: StreakMode | null = baseMode === 'restorable' || baseMode === 'restoreExhausted' ? (declined ? 'lost' : baseMode) : baseMode;
  const week: WeekDay[] | null = data && status ? weekDays(today, data.days, status.currentStreak > 0 || mode === 'restorable') : null;

  return {
    state,
    retry,
    status,
    mode,
    week,
    /** Số ngày của chuỗi đang chờ khôi phục; null khi không áp dụng hoặc không đếm được. */
    pending: data?.pending ?? null,
    today,
    justRestored: justRestored && mode === 'active',
    restoring,
    error,
    restore,
    decline: () => setDeclined(true),
  };
}
