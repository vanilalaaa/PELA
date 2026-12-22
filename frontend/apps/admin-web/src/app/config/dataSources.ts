/**
 * Bảng chọn nguồn dữ liệu cho từng màn nghiệp vụ. Chuyển một màn sang API thật = đổi một dòng ở đây
 * (giao diện không đổi). Chỉ màn đã có endpoint trong OpenAPI mới được đặt 'api'.
 * `VITE_DATA_SOURCE=mock` ép mọi màn dùng mock; chưa cấu hình `VITE_API_BASE_URL` thì cũng là mock.
 */
export const FEATURES = [
  'auth',
  'profile',
  'dashboard',
  'learners',
  'admins',
  'roadmap',
  'questionBank',
  'listeningImport',
  'listeningCatalog',
  'writingImport',
  'writingCatalog',
  'reports',
  'activityLog',
  'appRatings',
] as const

export type FeatureName = (typeof FEATURES)[number]
export type DataSource = 'api' | 'mock'

export const dataSources: Record<FeatureName, DataSource> = {
  // Đăng nhập, hồ sơ của tôi, danh bạ và nhật ký (UC-15, UC-17, UC-30): `/auth/*`, `/admin/me`, `/admin/admins`, `/admin/activity-log` đã có trong openapi.
  auth: 'api',
  profile: 'api',
  // Dashboard và Đánh giá app (UC-20): `/admin/dashboard`, `/admin/app-ratings` có trong openapi; phần so sánh kỳ trước (API-71) và
  // lọc số sao, kỳ tuần, người đánh giá (API-72) chưa có thì ẩn ở chế độ API.
  dashboard: 'api',
  // Tài khoản người học (UC-16): `/admin/users` theo Bảng 6.13, kiểu DTO tạm ở features/learners/infrastructure/pendingContracts.ts (API-41…44).
  learners: 'api',
  admins: 'api',
  roadmap: 'mock',
  questionBank: 'mock',
  // Nhập, danh sách, sửa và ngừng sử dụng Listening: `/admin/imports`, `/admin/question-bank`, `/admin/listening/clips` theo Bảng 6.13,
  // DTO tạm ở features/question-bank/infrastructure/pendingContracts.ts. Đổi thứ tự (API-26) không có trong thiết kế nên bị ẩn khi chạy API thật.
  listeningImport: 'api',
  listeningCatalog: 'api',
  // Nhập và danh sách Writing (UC-19): `/admin/imports`, `/admin/question-bank` theo Bảng 6.13, DTO tạm ở features/question-bank/infrastructure/pendingContracts.ts (API-34…36).
  // Nhập thủ công (API-37) không có trong thiết kế nên bị ẩn khi chạy API thật.
  writingImport: 'api',
  writingCatalog: 'api',
  // Report người dùng và Báo lỗi ứng dụng (UC-29): `/admin/reports`, `/admin/app-reports` theo Bảng 6.13, DTO tạm ở features/reports/infrastructure/pendingContracts.ts (API-45…49).
  // Bỏ qua hàng loạt (API-33) không có trong thiết kế nên bị ẩn khi chạy API thật.
  reports: 'api',
  activityLog: 'api',
  appRatings: 'api',
}

export interface DataSourceEnv {
  /** VITE_DATA_SOURCE: 'mock' ép mọi màn dùng mock; giá trị khác bị bỏ qua. */
  forced: string | undefined
  /** Base URL đã ghép /v1; null = chưa cấu hình backend. */
  apiBaseUrl: string | null
}

/** Chuẩn hóa VITE_API_BASE_URL: bỏ khoảng trắng và dấu / cuối, thêm /v1 nếu chưa có; rỗng → null. */
export function readApiBaseUrl(raw: string | undefined): string | null {
  const trimmed = raw?.trim().replace(/\/+$/, '')
  if (!trimmed) return null
  return trimmed.endsWith('/v1') ? trimmed : `${trimmed}/v1`
}

/** Nguồn thực tế của một màn: ép mock, hoặc chưa có backend, thì luôn là mock. */
export function resolveDataSource(feature: FeatureName, env: DataSourceEnv, table = dataSources): DataSource {
  if (env.forced?.trim().toLowerCase() === 'mock') return 'mock'
  if (!env.apiBaseUrl) return 'mock'
  return table[feature]
}
