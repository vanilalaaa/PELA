/**
 * Phần HTTP dùng chung mobile và admin-web, không phụ thuộc nền tảng (không Expo, không DOM riêng):
 * lỗi API, middleware gắn Bearer + làm mới phiên, bộ điều phối refresh single-flight và giao diện TokenStore.
 * Hiện thực lưu token (expo-secure-store, localStorage) nằm ở từng app.
 */
export { ApiRequestError, CLIENT_ERROR_CODES, parseRetryAfter, toApiRequestError, toNetworkError } from './ApiRequestError';
export { createAuthMiddleware, isPublicAuthPath, toStandardResponse } from './authMiddleware';
export type { AuthMiddlewareDeps } from './authMiddleware';
export { createRefreshCoordinator } from './refreshCoordinator';
export type { RefreshCoordinator, RefreshCoordinatorDeps } from './refreshCoordinator';
export { createMemoryTokenStore } from './tokenStore';
export type { SessionTokens, TokenStore } from './tokenStore';
