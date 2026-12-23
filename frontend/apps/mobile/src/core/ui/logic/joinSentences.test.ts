import { describe, expect, it } from 'vitest';
import { joinSentences } from './joinSentences';

describe('joinSentences', () => {
  it('câu đã có dấu kết câu thì không thêm dấu chấm', () => {
    expect(joinSentences(['Tài khoản đang bị đình chỉ.', 'Lý do: Spam.'])).toBe('Tài khoản đang bị đình chỉ. Lý do: Spam.');
  });
  it('câu chưa có dấu kết câu thì thêm dấu chấm; bỏ phần rỗng', () => {
    expect(joinSentences(['Lỗi', undefined, '', null, 'Vui lòng thử lại.'])).toBe('Lỗi. Vui lòng thử lại.');
    expect(joinSentences([undefined])).toBe('');
  });
});
