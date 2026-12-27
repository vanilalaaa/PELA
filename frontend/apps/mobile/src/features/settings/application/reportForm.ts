import type { AppReportCategory } from './types';

/** Thứ tự loại báo lỗi hiện ở form (openapi `category`). */
export const REPORT_CATEGORIES: readonly AppReportCategory[] = ['bug', 'wrong_content', 'suggestion', 'other'];

/** Form hợp lệ khi đã chọn loại và nội dung không rỗng, ≤ 1.000 ký tự (UC-31). */
export function canSubmitReport(category: AppReportCategory | null, message: string, max = 1000): boolean {
  const length = message.trim().length;
  return category !== null && length > 0 && length <= max;
}
