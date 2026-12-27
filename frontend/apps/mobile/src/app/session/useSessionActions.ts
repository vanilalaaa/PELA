import { useCallback, useEffect } from 'react';
import { onlineManager } from '@tanstack/react-query';
import type { LoginInput, Me } from '../../features/auth/application';
import { infrastructure, onSessionExpired, sessionSnapshots } from '../container';
import { bootstrapSession, isSessionRejected } from './bootstrapSession';
import { completeSignIn } from './completeSignIn';
import { logoutSession } from './logoutSession';
import { useUseCases } from '../UseCasesContext';
import { useSession } from './sessionStore';

/**
 * Khởi động phiên một lần: có token thì lấy /me + trạng thái onboarding, không thì về signedOut.
 * Lỗi tạm thời (mạng, timeout, 5xx) thì vào app bằng ảnh chụp phiên đã lưu (stale) và xác nhận lại khi
 * có mạng; chỉ về AuthStack khi server từ chối phiên. Đồng thời lưu ảnh chụp mỗi khi phiên đổi và nghe
 * sự kiện "phiên hết hạn" (refresh thất bại).
 */
export function useSessionBootstrap() {
  const { auth, onboarding } = useUseCases();

  useEffect(() => {
    let active = true;
    const deps = {
      restoreSession: () => auth.restoreSession(),
      getOnboardingStatus: () => onboarding.getStatus(),
      clearTokens: () => infrastructure.tokenStore.clear(),
      loadSnapshot: () => sessionSnapshots.load(),
      clearSnapshot: () => sessionSnapshots.clear(),
    };
    (async () => {
      try {
        const result = await bootstrapSession(deps);
        if (!active) return;
        if (result.status === 'signedIn') useSession.getState().signIn(result.me, result.onboardingEntry, { stale: result.stale });
        else useSession.getState().signOut();
      } catch {
        if (active) useSession.getState().signOut();
      }
    })();

    // Đang dùng ảnh chụp: có mạng lại thì gọi lại /me. Giữ màn onboarding đang ở (không giật màn).
    let verifying = false;
    const verify = async () => {
      if (verifying || !useSession.getState().stale || !onlineManager.isOnline()) return;
      verifying = true;
      try {
        const me = await auth.getMe();
        if (active) useSession.setState({ me, stale: false });
      } catch (error) {
        if (active && isSessionRejected(error)) {
          await infrastructure.tokenStore.clear();
          useSession.getState().signOut();
        }
      } finally {
        verifying = false;
      }
    };
    const unsubscribeOnline = onlineManager.subscribe((online) => {
      if (online) void verify();
    });

    // Lưu ảnh chụp khi tài khoản hoặc bước onboarding đổi; đăng xuất thì xoá.
    const unsubscribeStore = useSession.subscribe((state, prev) => {
      if (state.status === 'signedOut' && prev.status !== 'signedOut') void sessionSnapshots.clear().catch(() => undefined);
      // Đăng xuất, xóa tài khoản, phiên hết hạn: quên tài khoản Google đã chọn để lần sau được chọn lại.
      if (state.status === 'signedOut' && prev.status === 'signedIn') void auth.signOutGoogle();
      if (state.status === 'signedIn' && state.me && (state.me !== prev.me || state.onboardingEntry !== prev.onboardingEntry)) {
        void sessionSnapshots.save({ me: state.me, onboardingEntry: state.onboardingEntry }).catch(() => undefined);
      }
      if (state.stale && !prev.stale) void verify();
    });

    const unsubscribeExpired = onSessionExpired(() => useSession.getState().signOut());
    return () => {
      active = false;
      unsubscribeOnline();
      unsubscribeStore();
      unsubscribeExpired();
    };
  }, [auth, onboarding]);
}

/** Hành động đăng nhập/đăng xuất dùng ở màn; lỗi (ApiRequestError) ném lại cho màn hiển thị. */
export function useSessionActions() {
  const { auth, onboarding, push } = useUseCases();

  const finish = useCallback(
    async (signIn: () => Promise<Me | null>, forgetAccount?: (error: unknown) => Promise<void>) => {
      const done = await completeSignIn({
        signIn,
        getOnboardingStatus: () => onboarding.getStatus(),
        clearTokens: () => infrastructure.tokenStore.clear(),
        forgetAccount,
      });
      if (done) {
        // Lần đăng xuất trước đã khóa việc gửi thiết bị; đăng nhập xong thì mở lại.
        push.reopen();
        useSession.getState().signIn(done.me, done.onboardingEntry);
      }
    },
    [onboarding, push],
  );

  const login = useCallback((input: LoginInput, remember = true) => finish(() => auth.login(input, { remember })), [auth, finish]);

  /** Đăng nhập Google (UC-01 3.0): người dùng hủy thì không đổi gì; người mới vào khảo sát như đăng nhập thường. */
  const loginWithGoogle = useCallback(
    (remember = true) => finish(() => auth.loginWithGoogle({ remember }), (error) => auth.forgetGoogleAfterFailure(error)),
    [auth, finish],
  );

  /** `allDevices`: người dùng chọn "Đăng xuất trên mọi thiết bị" (Auth.Logout.MultiDevice). */
  const logout = useCallback(
    (allDevices = false) =>
      logoutSession(
        {
          // Còn token phiên: báo server thôi gửi push về máy này (UC-27). Lỗi không chặn đăng xuất; chờ tối đa vài giây.
          unregisterPush: () => push.unregister(),
          logout: (all) => auth.logout(all),
          // Đăng xuất mọi thiết bị lỗi thì máy này vẫn đăng nhập: mở lại và gửi lại thiết bị đã bỏ đăng ký ở trên.
          restorePush: async () => {
            push.reopen();
            const userId = useSession.getState().me?.userId;
            if (userId) await push.syncDevice(userId);
          },
          signOut: () => useSession.getState().signOut(),
        },
        allDevices,
      ),
    [auth, push],
  );

  return { login, loginWithGoogle, logout, completeOnboarding: useSession.getState().completeOnboarding };
}
