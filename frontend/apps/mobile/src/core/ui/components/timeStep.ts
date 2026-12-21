/** Bước chỉnh giờ/phút của TimePickerSheet: vòng quanh 0–23 và 0–59, phút nhảy theo `MINUTE_STEP`. */
export const MINUTE_STEP = 5;

export function stepHour(hour: number, delta: 1 | -1): number {
  return (hour + delta + 24) % 24;
}

export function stepMinute(minute: number, delta: 1 | -1): number {
  const next = (minute + delta * MINUTE_STEP) % 60;
  return next < 0 ? next + 60 : next;
}

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}
