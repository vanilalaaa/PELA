import { useCallback, useState } from 'react';
import { useUseCases } from '../../../app/UseCasesContext';
import type { NotificationPreference, NotificationPreferencePatch } from '../application/types';
import { normalizeRemindTime } from '../application/remindTime';
import { useRemoteContent } from '../../../app/hooks/useRemoteContent';

/**
 * ViewModel 42b Thông báo (UC-27): công tắc đổi ngay trên màn (lạc quan), lưu lên server từng thay đổi;
 * lưu lỗi thì trả công tắc về giá trị cũ và báo. Cần mạng để lưu, nên offline cũng coi là lỗi lưu.
 */
export function useNotificationSettingsViewModel(onSaveFailed: () => void) {
  const { settings } = useUseCases();
  const { state, retry } = useRemoteContent(() => settings.getNotificationPreference());
  const [overrides, setOverrides] = useState<NotificationPreferencePatch>({});

  const pref: NotificationPreference | null = state.status === 'ready' ? { ...state.data, ...overrides, remindTime: normalizeRemindTime(overrides.remindTime ?? state.data.remindTime) } : null;

  const update = useCallback(
    (patch: NotificationPreferencePatch) => {
      setOverrides((prev) => ({ ...prev, ...patch }));
      settings.updateNotificationPreference(patch).catch(() => {
        setOverrides((prev) => {
          const next = { ...prev };
          for (const key of Object.keys(patch) as (keyof NotificationPreference)[]) delete next[key];
          return next;
        });
        onSaveFailed();
      });
    },
    [settings, onSaveFailed],
  );

  return { state, retry, pref, update };
}
