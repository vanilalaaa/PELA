import { describe, expect, it } from 'vitest';
import { MINUTE_STEP, pad2, stepHour, stepMinute } from './timeStep';

describe('timeStep', () => {
  it('vòng giờ qua 0 và 23', () => {
    expect(stepHour(23, 1)).toBe(0);
    expect(stepHour(0, -1)).toBe(23);
    expect(stepHour(8, 1)).toBe(9);
  });
  it('phút nhảy theo bước và vòng qua 0 và 55', () => {
    expect(MINUTE_STEP).toBe(5);
    expect(stepMinute(55, 1)).toBe(0);
    expect(stepMinute(0, -1)).toBe(55);
    expect(stepMinute(20, 1)).toBe(25);
  });
  it('pad2 thêm số 0 đứng đầu', () => {
    expect(pad2(5)).toBe('05');
    expect(pad2(20)).toBe('20');
  });
});
