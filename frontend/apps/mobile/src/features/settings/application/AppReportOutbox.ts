import type { AppReportInput } from './types';

/**
 * Hàng chờ báo lỗi ứng dụng gửi lúc offline (UC-31 A2, BR-13), riêng cho từng người dùng; `reportId` giúp gửi lại an toàn.
 * Mỗi thao tác chỉ đụng một bản ghi (không có "đọc cả danh sách rồi ghi đè"), nên màn Báo lỗi và đồng bộ nền chạy cùng lúc
 * không làm mất báo cáo của nhau.
 */
export interface AppReportOutbox {
  /** Thêm một báo cáo; cùng `reportId` thì không nhân đôi. */
  enqueue(userId: string, input: AppReportInput): Promise<void>;
  /** Các báo cáo đang chờ gửi, cũ trước. */
  pending(userId: string): Promise<AppReportInput[]>;
  /** Bỏ đúng một báo cáo (đã gửi hoặc bị server từ chối). */
  remove(userId: string, reportId: string): Promise<void>;
}
