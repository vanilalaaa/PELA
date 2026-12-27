import { create } from 'zustand';
import { GoogleSignInError, type GoogleIdentityPort } from '../../application';

/**
 * Kết quả của hộp chọn tài khoản Google ở chế độ mock (không gọi Google thật). Năm ca đầu trả ID token giả để server giả
 * quyết định như backend; bốn ca sau dừng ở phía Google.
 */
export const MOCK_GOOGLE_CASES = [
  'newUser',
  'existing',
  'suspended',
  'pendingDeletion',
  'invalidToken',
  'cancelled',
  'playServices',
  'network',
  'config',
] as const;
export type MockGoogleCase = (typeof MOCK_GOOGLE_CASES)[number];

/** Tiền tố ID token giả; phần sau là ca (`mock-google.newUser`). */
export const MOCK_GOOGLE_TOKEN_PREFIX = 'mock-google.';

export const useMockGoogleSettings = create<{ value: MockGoogleCase; set: (next: MockGoogleCase) => void }>((set) => ({
  value: 'existing',
  set: (value) => set({ value }),
}));

const GOOGLE_SIDE: Partial<Record<MockGoogleCase, GoogleSignInError['kind']>> = {
  playServices: 'playServices',
  network: 'network',
  config: 'config',
};

/** Google Sign-In giả: ca lấy lúc gọi (`getCase`), mặc định theo lựa chọn ở DevUiKit. */
export function createMockGoogleIdentity(getCase: () => MockGoogleCase = () => useMockGoogleSettings.getState().value): GoogleIdentityPort {
  return {
    async signIn() {
      const current = getCase();
      if (current === 'cancelled') return { kind: 'cancelled' };
      const failure = GOOGLE_SIDE[current];
      if (failure) throw new GoogleSignInError(failure);
      return { kind: 'success', idToken: `${MOCK_GOOGLE_TOKEN_PREFIX}${current}` };
    },
    async signOut() {},
  };
}
