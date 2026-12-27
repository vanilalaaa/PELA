import { afterEach, beforeEach, vi } from 'vitest';

/**
 * Mỗi lần gọi `Date.now()` trả về một mili giây lớn hơn lần trước. WatermelonDB lấy `created_at` từ `Date.now()`, nên
 * hai dòng tạo liền nhau trên máy nhanh có thể trùng mili giây và `sortBy('created_at')` không còn thứ tự xác định.
 * Gọi trong `describe` của các test kiểm thứ tự hàng chờ.
 */
export function installTickingClock(): void {
  beforeEach(() => {
    let now = Date.now();
    vi.spyOn(Date, 'now').mockImplementation(() => ++now);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });
}
