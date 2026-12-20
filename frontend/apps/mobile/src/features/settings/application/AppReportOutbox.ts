import type { AppReportInput } from './types';

/** Hàng chờ báo lỗi ứng dụng gửi lúc offline (UC-31 A2, BR-13), riêng cho từng người dùng; `reportId` giúp gửi lại an toàn. */
export interface AppReportOutbox {
  list(userId: string): Promise<AppReportInput[]>;
  replace(userId: string, items: AppReportInput[]): Promise<void>;
}
