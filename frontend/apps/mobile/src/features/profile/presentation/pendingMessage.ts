import type { TFunction } from 'i18next';
import { pendingParts, type LogoutCheck } from '../application/logoutFlow';

/**
 * Câu cảnh báo khi còn dữ liệu chờ đồng bộ (BR-13). Có số theo loại thì liệt kê (bài học, bài nghe, thử thách, báo lỗi),
 * không thì dùng câu chung. `scope` chọn hành động: đăng xuất hoặc xóa tài khoản.
 */
export function pendingMessage(t: TFunction, check: Extract<LogoutCheck, { kind: 'pending' }>, scope: 'logout' | 'delete'): string {
  const parts = check.kinds ? pendingParts(check.kinds) : [];
  if (parts.length === 0) return t(`pendingData.${scope}.generic`);
  const list = parts.map((p) => t(`pendingData.kind.${p.kind}`, { count: p.count })).join(', ');
  return t(`pendingData.${scope}.listed`, { list });
}
