import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { StackActions, type NavigationContainerRefWithCurrent } from '@react-navigation/native';
import type { PushMessage } from '../../features/settings/application/push';
import { openNotificationTarget, type NotificationNavigator } from '../../features/settings/presentation/openNotificationTarget';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import type { RootBranch } from '../session/rootBranch';
import { useSession } from '../session/sessionStore';
import { useUseCases } from '../UseCasesContext';
import type { RootStackParamList } from '../navigation/types';

/**
 * Thông báo đẩy ở tầng gốc (UC-27, CI-2):
 * - Vào app sau onboarding (Home): hỏi quyền một lần trên máy rồi đăng ký thiết bị; gửi lại khi về lại app (quyền có thể
 *   đã đổi trong cài đặt máy), có mạng lại, hoặc FCM đổi token.
 * - Chạm thông báo: đánh dấu đã đọc, mở màn theo FLOW-12 khi điều hướng sẵn sàng và đã ở nhánh chính; chưa đăng nhập thì giữ lại tới khi vào.
 */
export function usePushNotifications(navigation: NavigationContainerRefWithCurrent<RootStackParamList>, ready: boolean, branch: RootBranch): void {
  const { push } = useUseCases();
  const userId = useSession((s) => (s.status === 'signedIn' && s.onboardingDone ? (s.me?.userId ?? null) : null));
  const online = useOnlineStatus();
  const [opened, setOpened] = useState<PushMessage | null>(null);

  useEffect(() => {
    if (!userId || !push.supported) return;
    // Đã hỏi rồi thì chỉ gửi lại thiết bị; chạy lại khi có mạng lại để gửi lần trước chưa tới.
    void push.askPermissionOnce(userId);
    const offToken = push.onTokenChange((token) => void push.syncDevice(userId, token));
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void push.syncDevice(userId);
    });
    return () => {
      offToken();
      sub.remove();
    };
  }, [push, userId, online]);

  useEffect(() => push.onOpen(setOpened), [push]);

  // Thông báo chạm lúc chưa đăng nhập thuộc phiên cũ: đăng xuất thì bỏ.
  useEffect(
    () =>
      useSession.subscribe((state, prev) => {
        if (state.status === 'signedOut' && prev.status !== 'signedOut') setOpened(null);
      }),
    [],
  );

  useEffect(() => {
    if (!opened || !ready || branch !== 'main') return;
    let cancelled = false;
    void push.markOpened(opened);
    void push.targetOf(opened).then((target) => {
      if (cancelled) return;
      setOpened(null);
      if (navigation.isReady()) openNotificationTarget(rootNavigator(navigation), target);
    });
    return () => {
      cancelled = true;
    };
  }, [opened, ready, branch, push, navigation]);
}

/**
 * Container ref không có `popTo` của stack: gửi thẳng lệnh tới stack gốc, để chạm push có đích là tab cũng quay về bộ tab đang
 * có như khi chạm trong hộp thư (GAP-143).
 */
function rootNavigator(navigation: NavigationContainerRefWithCurrent<RootStackParamList>): NotificationNavigator {
  return {
    navigate: ((...args: Parameters<NotificationNavigator['navigate']>) => navigation.navigate(...args)) as NotificationNavigator['navigate'],
    popTo: ((...args: Parameters<typeof StackActions.popTo>) => navigation.dispatch(StackActions.popTo(...args))) as NotificationNavigator['popTo'],
  };
}
