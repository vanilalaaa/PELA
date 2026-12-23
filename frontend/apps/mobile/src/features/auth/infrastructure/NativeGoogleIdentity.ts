import { GoogleSignin, isCancelledResponse, isErrorWithCode, statusCodes } from '@react-native-google-signin/google-signin';
import { GoogleSignInError, type GoogleIdentityPort, type GoogleSignInErrorKind } from '../application';

/** Mã lỗi Google Play Services (CommonStatusCodes) mà thư viện trả nguyên trên Android. */
const NETWORK_ERROR = '7';
const DEVELOPER_ERROR = '10';

/** Đổi lỗi native sang loại của app; chỉ ghi mã lỗi (không token, không email) và chỉ ở bản dev. */
export function googleErrorKind(error: unknown): GoogleSignInErrorKind | 'cancelled' {
  if (!isErrorWithCode(error)) return 'unknown';
  switch (error.code) {
    case statusCodes.SIGN_IN_CANCELLED:
      return 'cancelled';
    case statusCodes.IN_PROGRESS:
      return 'inProgress';
    case statusCodes.PLAY_SERVICES_NOT_AVAILABLE:
      return 'playServices';
    case NETWORK_ERROR:
      return 'network';
    case DEVELOPER_ERROR:
      return 'config';
    default:
      return 'unknown';
  }
}

/**
 * Google Sign-In native (`@react-native-google-signin/google-signin`, Android tự liên kết; iOS chưa cấu hình). Chỉ cần
 * Web Client ID: ID token có `aud` là client này để Supabase Auth kiểm (`grant_type=id_token`).
 */
export function createNativeGoogleIdentity(webClientId: string): GoogleIdentityPort {
  let configured = false;
  const ensureConfigured = () => {
    if (configured) return;
    GoogleSignin.configure({ webClientId });
    configured = true;
  };

  return {
    async signIn() {
      ensureConfigured();
      try {
        await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
        const response = await GoogleSignin.signIn();
        if (isCancelledResponse(response)) return { kind: 'cancelled' };
        const idToken = response.data.idToken;
        // Không có ID token: thường do thiếu hoặc sai Web Client ID.
        if (!idToken) throw new GoogleSignInError('config');
        return { kind: 'success', idToken };
      } catch (error) {
        if (error instanceof GoogleSignInError) throw error;
        const kind = googleErrorKind(error);
        if (kind === 'cancelled') return { kind: 'cancelled' };
        if (__DEV__ && isErrorWithCode(error)) console.warn(`[google-sign-in] native error code ${error.code}`);
        throw new GoogleSignInError(kind);
      }
    },
    async signOut() {
      ensureConfigured();
      await GoogleSignin.signOut();
    },
  };
}
