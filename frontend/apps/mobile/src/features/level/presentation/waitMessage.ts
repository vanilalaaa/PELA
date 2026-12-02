import type { TFunction } from 'i18next';
import { waitLeft } from '../../../core/application/countdown';

/** "… sau n ngày / n giờ nữa" (UC-25 E3) từ mốc server; hết chờ thì chuỗi rỗng. */
export function waitMessage(t: TFunction, untilIso: string | null, daysKey: string, hoursKey: string, extra: Record<string, unknown> = {}): string {
  const w = waitLeft(untilIso, Date.now());
  return w ? t(w.unit === 'days' ? daysKey : hoursKey, { ...extra, count: w.count }) : '';
}
