import type { SyncWorkerStatus } from './syncWorker';

/** Trạng thái đồng bộ cho Cài đặt (UC-14, Offline.Sync): khóa i18n `settings.sync.*` và giờ đồng bộ gần nhất. */
export type SyncStatusKey = 'syncing' | 'offline' | 'never' | 'failed' | 'at';

export interface SyncStatusView {
  key: SyncStatusKey;
  /** `HH:mm` nếu cùng ngày, `dd/MM HH:mm` nếu khác ngày; chỉ có với `at` và `failed` (lần thành công trước đó). */
  time: string | null;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Giờ địa phương của máy (`Date` theo múi giờ máy). */
export function formatSyncTime(at: number, now: number): string {
  const d = new Date(at);
  const today = new Date(now);
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const sameDay = d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth() && d.getDate() === today.getDate();
  return sameDay ? hm : `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${hm}`;
}

export function syncStatusView(status: SyncWorkerStatus, online: boolean, now: number): SyncStatusView {
  const time = status.lastSuccessAt === null ? null : formatSyncTime(status.lastSuccessAt, now);
  if (status.running) return { key: 'syncing', time };
  if (!online) return { key: 'offline', time };
  if (status.lastFailure && status.lastFailure !== 'offline') return { key: 'failed', time };
  if (status.lastFailure === 'offline') return { key: 'offline', time };
  return time === null ? { key: 'never', time } : { key: 'at', time };
}
