import { describe, expect, it } from 'vitest';
import { countdownSeconds, formatMinSec, secondsUntil } from './countdown';

describe('secondsUntil', () => {
  it('làm tròn lên, không âm', () => {
    expect(secondsUntil(10_500, 10_000)).toBe(1);
    expect(secondsUntil(40_000, 10_000)).toBe(30);
    expect(secondsUntil(5_000, 10_000)).toBe(0);
  });
});

describe('countdownSeconds', () => {
  it('mốc đếm cũ hơn giờ thật (mở màn từ 100 giây trước): không hiện quá thời gian chờ 60 giây', () => {
    const real = 100_000;
    expect(countdownSeconds(real + 60_000, real - 100_000, real)).toBe(60);
  });
  it('mốc đếm mới hơn thì dùng mốc đếm; không có mốc thì 0', () => {
    expect(countdownSeconds(160_000, 130_000, 120_000)).toBe(30);
    expect(countdownSeconds(null, 0, 0)).toBe(0);
  });
});

describe('formatMinSec', () => {
  it('phút:giây, phút không đệm, chạy tới gần 1 tiếng', () => {
    expect(formatMinSec(45)).toBe('0:45');
    expect(formatMinSec(60)).toBe('1:00');
    expect(formatMinSec(605)).toBe('10:05');
    expect(formatMinSec(3599)).toBe('59:59');
    expect(formatMinSec(3600)).toBe('60:00');
  });
  it('làm tròn lên phần lẻ, không âm', () => {
    expect(formatMinSec(0.2)).toBe('0:01');
    expect(formatMinSec(-3)).toBe('0:00');
  });
});
