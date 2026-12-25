import { useEffect, useState } from 'react';
import { countdownSeconds } from '../../application/countdown';

/**
 * Đếm ngược giây đến một mốc (ms); 0 khi chưa đặt hoặc đã qua. Cập nhật mỗi giây khi còn đang đếm. Mỗi lần cập nhật tính lại
 * từ đồng hồ, nên app vào nền (bộ đếm dừng) rồi quay lại vẫn hiện đúng thời gian còn lại.
 */
export function useSecondsLeft(availableAt: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (availableAt === null || availableAt <= Date.now()) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [availableAt]);
  return countdownSeconds(availableAt, now, Date.now());
}
