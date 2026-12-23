import type { Middleware } from '../index';
import type { RefreshCoordinator } from './refreshCoordinator';
import type { TokenStore } from './tokenStore';

/**
 * Endpoint /auth/* công khai: không gắn Bearer, không refresh khi 401 (vd. login sai mật khẩu
 * trả 401 INVALID_CREDENTIALS, social-login sai idToken trả 401 INVALID_SOCIAL_TOKEN — không phải phiên hết hạn). /auth/logout cần token nên không ở đây.
 */
export function isPublicAuthPath(schemaPath: string): boolean {
  return (
    schemaPath === '/auth/login' ||
    schemaPath === '/auth/register' ||
    schemaPath === '/auth/refresh' ||
    schemaPath === '/auth/social-login' ||
    schemaPath === '/auth/resend-verification' ||
    schemaPath.startsWith('/auth/password/')
  );
}

const NO_BODY_STATUSES = new Set([101, 204, 205, 304]);

/** Phần của `Response` cần để chép sang `Response` chuẩn (FetchResponse của expo/fetch có đủ). */
type ResponseLike = Pick<Response, 'status' | 'statusText' | 'headers' | 'text'>;

/**
 * openapi-fetch chỉ nhận `Response` toàn cục từ `onResponse`. Trên React Native (Expo SDK 52+), `fetch` toàn cục là
 * `expo/fetch` và trả `FetchResponse` (không phải `instanceof Response`), nên request thử lại sau refresh bị openapi-fetch
 * từ chối ("onResponse: must return new Response()"). Chép sang `Response` chuẩn: cùng status, header, body (dạng chữ UTF-8).
 */
export async function toStandardResponse(response: ResponseLike): Promise<Response> {
  if (response instanceof Response) return response;
  // Đọc dạng chữ (API chỉ trả JSON): `Response` của whatwg-fetch trên React Native đọc ArrayBuffer từng byte, không giải mã
  // UTF-8, nên chữ tiếng Việt sẽ vỡ ("Huá»³nh" thay cho "Huỳnh").
  const body = NO_BODY_STATUSES.has(response.status) ? null : await response.text();
  return new Response(body, { status: response.status, statusText: response.statusText, headers: new Headers(response.headers) });
}

export interface AuthMiddlewareDeps {
  tokenStore: TokenStore;
  coordinator: RefreshCoordinator;
  /** Inject để test; mặc định fetch toàn cục. */
  fetchFn?: typeof fetch;
}

/**
 * Middleware openapi-fetch: gắn `Authorization: Bearer`; gặp 401 thì làm mới phiên (single-flight)
 * và thử lại request đúng một lần. Request thử lại gọi thẳng fetch nên không đi lại middleware →
 * không lặp vô hạn; nếu vẫn 401 thì trả nguyên response cho caller.
 */
export function createAuthMiddleware({ tokenStore, coordinator, fetchFn }: AuthMiddlewareDeps): Middleware {
  // Bản sao request trước khi gửi (body chỉ đọc được một lần) để thử lại sau refresh.
  const pending = new Map<string, Request>();
  const doFetch = (req: Request) => (fetchFn ?? fetch)(req);

  return {
    async onRequest({ request, schemaPath, id }) {
      if (isPublicAuthPath(schemaPath)) return undefined;
      const tokens = await tokenStore.get();
      if (tokens) request.headers.set('Authorization', `Bearer ${tokens.accessToken}`);
      pending.set(id, request.clone());
      return request;
    },

    async onResponse({ response, schemaPath, id }) {
      const original = pending.get(id);
      pending.delete(id);
      if (response.status !== 401 || isPublicAuthPath(schemaPath) || !original) return undefined;

      const tokens = await coordinator.refresh();
      if (!tokens) return undefined;

      const retry = new Request(original);
      retry.headers.set('Authorization', `Bearer ${tokens.accessToken}`);
      return toStandardResponse(await doFetch(retry));
    },

    onError({ id }) {
      pending.delete(id);
      return undefined;
    },
  };
}
