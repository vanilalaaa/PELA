import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useUseCases } from '../../../app/UseCasesContext';
import { useSnapshotResource } from '../../../app/hooks/useSnapshotResource';
import { useLogoutFlow } from '../../profile/presentation/useLogoutFlow';
import { notificationsSummary } from '../application/settingsUseCases';

interface Values {
  notifications: 'on' | 'off' | null;
  unread: number | null;
  blocked: number | null;
}

/** ViewModel 42 Cài đặt (UC-04, UC-27, UC-28, UC-31): giá trị phụ lấy từ nguồn chung của Hồ sơ, Thông báo, Danh sách chặn. */
export function useSettingsViewModel() {
  const { profile, settings, social } = useUseCases();
  const me = useSnapshotResource('profile', profile.snapshots, profile.getProfile);
  const logout = useLogoutFlow(me.online);
  const [values, setValues] = useState<Values>({ notifications: null, unread: null, blocked: null });

  // Làm mới mỗi lần quay lại màn: vừa đổi công tắc hoặc bỏ chặn xong thì giá trị phụ đổi theo. Lỗi thì ẩn giá trị.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      void Promise.allSettled([settings.getNotificationPreference(), settings.listNotifications(1, 1), social.listBlocked()]).then(([pref, inbox, blocked]) => {
        if (!active) return;
        setValues({
          notifications: pref.status === 'fulfilled' ? notificationsSummary(pref.value) : null,
          unread: inbox.status === 'fulfilled' ? inbox.value.unreadCount : null,
          blocked: blocked.status === 'fulfilled' ? blocked.value.length : null,
        });
      });
      return () => {
        active = false;
      };
    }, [settings, social]),
  );

  return {
    hasPassword: me.data ? me.data.hasPassword : undefined,
    cefrLevel: me.data?.cefrLevel ?? null,
    ...values,
    logout,
  };
}
