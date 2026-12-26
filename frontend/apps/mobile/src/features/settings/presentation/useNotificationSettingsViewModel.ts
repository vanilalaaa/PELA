import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import type { PushPermission } from '../application/push';
import { useUseCases } from '../../../app/UseCasesContext';
import type { NotificationPreference, NotificationPreferencePatch } from '../application/types';
import { normalizeRemindTime } from '../application/remindTime';
import { createPatchQueue } from '../application/patchQueue';
import { useRemoteContent } from '../../../app/hooks/useRemoteContent';

/**
 * ViewModel 42b Thông báo (UC-27): công tắc đổi ngay trên màn (lạc quan), lưu lên server từng thay đổi, tuần tự;
 * lưu lỗi thì trả công tắc về giá trị server đã xác nhận (không đè lên lần bấm sau) và báo. Cần mạng để lưu, nên offline cũng coi là lỗi lưu.
 */
export function useNotificationSettingsViewModel(onSaveFailed: () => void) {
  const { settings, push } = useUseCases();
  // Quyền thông báo của máy: đọc lại khi về từ cài đặt hệ thống. Chưa cấp (kể cả Android còn cho hỏi lại) thì hiện cảnh báo,
  // vì app chỉ hỏi một lần ở Home.
  const [permission, setPermission] = useState<PushPermission | null>(null);
  useEffect(() => {
    if (!push.supported) return;
    let active = true;
    const read = () =>
      void push.permission().then((p) => {
        if (active) setPermission(p);
      });
    read();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') read();
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, [push]);
  const { state, retry } = useRemoteContent(() => settings.getNotificationPreference());
  const [overrides, setOverrides] = useState<NotificationPreferencePatch>({});

  const pref: NotificationPreference | null = state.status === 'ready' ? { ...state.data, ...overrides, remindTime: normalizeRemindTime(overrides.remindTime ?? state.data.remindTime) } : null;

  // PATCH gửi tuần tự theo thứ tự bấm; hoàn tác khi lỗi chỉ chạm khoá chưa bị lần bấm sau đổi (xem patchQueue).
  const queue = useMemo(() => createPatchQueue<NotificationPreference>((patch) => settings.updateNotificationPreference(patch)), [settings]);

  const update = useCallback(
    (patch: NotificationPreferencePatch) => {
      setOverrides((prev) => ({ ...prev, ...patch }));
      void queue.submit(patch).then((result) => {
        if (result.ok) return;
        setOverrides((prev) => {
          const next: Record<string, unknown> = { ...prev };
          for (const key of Object.keys(result.revert)) {
            const value = result.revert[key as keyof NotificationPreference];
            if (value === undefined) delete next[key];
            else next[key] = value;
          }
          return next as NotificationPreferencePatch;
        });
        onSaveFailed();
      });
    },
    [queue, onSaveFailed],
  );

  return { state, retry, pref, update, permissionOff: permission !== null && permission !== 'granted' };
}
