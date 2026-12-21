/**
 * Bảng chọn nguồn dữ liệu cho từng tính năng. Quy tắc (thống nhất với admin-web, docs/api-requests.md):
 * - 'api': tính năng đã có `Api<Feature>Repository` và endpoint có trong openapi HOẶC Bảng 6.3–6.12 của tài liệu kiến trúc
 *   (DTO tạm ở `core/infrastructure/http/pendingContracts.ts`). Có EXPO_PUBLIC_API_BASE_URL thì gọi backend thật; không có
 *   (hoặc ép mock) thì chạy CÙNG repository đó trên server giả của `app/mockWiring.ts`. Không trộn mock với API trong một luồng.
 * - 'mock': tính năng chưa chuyển, chạy mock kiểu cũ (`app/legacyMocks.ts`).
 * Thao tác không có trong cả openapi lẫn Bảng 6.x chỉ chạy ở mock; ở chế độ API thì ẩn hoặc dùng giá trị mặc định theo SRS.
 */
export const FEATURES = [
  'auth',
  'onboarding',
  'placement',
  'home',
  'roadmap',
  'lesson',
  'finalTest',
  'challenge',
  'writing',
  'listening',
  'profile',
  'account',
  'social',
  'gamification',
  'streak',
  'leaderboard',
  'settings',
  'sync',
  'level',
] as const;

export type FeatureName = (typeof FEATURES)[number];
export type DataSource = 'api' | 'mock';

export const dataSources: Record<FeatureName, DataSource> = {
  // /auth/*, /me (Bảng 6.3, openapi).
  auth: 'api',
  // POST /onboarding/survey, GET /me (onboardingStatus), POST /placement-test/start-from-beginning (openapi).
  onboarding: 'api',
  // /placement-test/* (openapi).
  placement: 'api',
  // GET /home/summary, /roadmap*, /lessons/*, /topics/{id}/final-test/* (Bảng 6.5, openapi); trường tạm API-50, API-62, API-63.
  home: 'api',
  roadmap: 'api',
  lesson: 'api',
  finalTest: 'api',
  // /practice/hub, /challenge/* (Bảng 6.6, openapi; API-59, 60 đã có).
  challenge: 'api',
  // /practice/writing/* (openapi); còn trường tạm API-54, API-56.
  writing: 'api',
  // /practice/listening/* (Bảng 6.7, openapi); trường tạm API-57: tiến độ topic, đáp án và giải thích trong chi tiết bài.
  listening: 'api',
  // GET /profile/me, GET/PATCH /account, POST /account/avatar (openapi). Số ngày chờ và độ dài username: mặc định SRS (API-68).
  profile: 'api',
  // POST /me/reauth(+/otp), /account/change-password, /account/change-email, DELETE /account (openapi, ADR 0013). Còn thiếu xem/gửi lại/hủy
  // đổi email (API-67) và số ngày lưu (API-68): chế độ API ẩn hoặc dùng mặc định SRS.
  account: 'api',
  // /friends*, /users/*/block, /profile/{userId}, /reports (openapi).
  social: 'api',
  gamification: 'api',
  // GET /streak, POST /streak/restore, GET /streak/history (openapi).
  streak: 'api',
  // GET /leaderboard (openapi).
  leaderboard: 'api',
  // /settings/notifications, /notifications*, /app-rating, /app-reports, /settings/help|about (openapi).
  settings: 'api',
  sync: 'mock',
  // /level-change/*, /level-up-tests/* (openapi).
  level: 'api',
};

export interface DataSourceEnv {
  /** EXPO_PUBLIC_DATA_SOURCE: 'mock' ép mọi tính năng dùng mock; giá trị khác bị bỏ qua. */
  forced: string | undefined;
  /** Base URL đã ghép /v1; null = chưa cấu hình backend. */
  apiBaseUrl: string | null;
}

/** Nguồn thực tế của một tính năng: ép mock, hoặc chưa có backend, thì luôn là mock. */
export function resolveDataSource(feature: FeatureName, env: DataSourceEnv, table = dataSources): DataSource {
  if (env.forced?.trim().toLowerCase() === 'mock') return 'mock';
  if (!env.apiBaseUrl) return 'mock';
  return table[feature];
}
