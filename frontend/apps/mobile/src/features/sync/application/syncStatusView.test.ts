import { describe, expect, it } from 'vitest';
import { formatSyncTime, syncStatusView } from './syncStatusView';
import type { SyncWorkerStatus } from './syncWorker';

const NOW = new Date(2026, 11, 24, 15, 30).getTime();
const base: SyncWorkerStatus = { running: false, lastSuccessAt: null, lastFailureAt: null, lastFailure: null };

describe('syncStatusView', () => {
  it('đang chạy ưu tiên hơn mọi trạng thái', () => {
    expect(syncStatusView({ ...base, running: true, lastFailure: 'server' }, false, NOW).key).toBe('syncing');
  });
  it('chưa từng đồng bộ; đồng bộ xong thì hiện giờ', () => {
    expect(syncStatusView(base, true, NOW)).toEqual({ key: 'never', time: null });
    expect(syncStatusView({ ...base, lastSuccessAt: new Date(2026, 11, 24, 9, 5).getTime() }, true, NOW)).toEqual({ key: 'at', time: '09:05' });
  });
  it('mất mạng: báo không có mạng, giữ giờ lần trước', () => {
    expect(syncStatusView({ ...base, lastSuccessAt: NOW }, false, NOW)).toEqual({ key: 'offline', time: '15:30' });
    expect(syncStatusView({ ...base, lastFailure: 'offline' }, true, NOW).key).toBe('offline');
  });
  it('lỗi server hoặc lỗi khác: chưa đồng bộ được', () => {
    expect(syncStatusView({ ...base, lastFailure: 'server', lastSuccessAt: NOW }, true, NOW)).toEqual({ key: 'failed', time: '15:30' });
    expect(syncStatusView({ ...base, lastFailure: 'unknown' }, true, NOW).key).toBe('failed');
  });
  it('khác ngày thì kèm ngày/tháng', () => {
    expect(formatSyncTime(new Date(2026, 11, 23, 22, 0).getTime(), NOW)).toBe('23/12 22:00');
  });
});
