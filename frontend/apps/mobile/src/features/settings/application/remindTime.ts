/** Giờ nhắc UC-27 hiển thị theo HH:mm; giá trị lỗi rơi về mặc định 20:00. */
export const DEFAULT_REMIND_TIME = '20:00';

export function normalizeRemindTime(value: string | null | undefined): string {
  return value && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : DEFAULT_REMIND_TIME;
}
