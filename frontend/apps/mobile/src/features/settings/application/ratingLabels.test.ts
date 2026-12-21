import { describe, expect, it } from 'vitest';
import { ratingAsksForComment, ratingLabelKey } from './ratingLabels';

describe('ratingLabels', () => {
  it('nhãn theo 1–5 sao, ngoài khoảng thì không có', () => {
    expect(ratingLabelKey(1)).toBe('settings.rating.label.1');
    expect(ratingLabelKey(5)).toBe('settings.rating.label.5');
    expect(ratingLabelKey(0)).toBeNull();
    expect(ratingLabelKey(6)).toBeNull();
    expect(ratingLabelKey(2.5)).toBeNull();
  });
  it('ô góp ý hiện với 1–4 sao, không hiện khi chưa chọn hoặc 5 sao', () => {
    expect([0, 1, 4, 5].map(ratingAsksForComment)).toEqual([false, true, true, false]);
  });
});
