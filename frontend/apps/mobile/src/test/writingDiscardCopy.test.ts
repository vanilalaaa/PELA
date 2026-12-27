import { describe, expect, it } from 'vitest';
import en from '../core/infrastructure/i18n/locales/en.json';
import vi from '../core/infrastructure/i18n/locales/vi.json';

/** Hộp xác nhận bỏ nháp (GAP-141): câu thêm cho nháp đang chờ lượt chấm, ở Soạn bài và trên thẻ của hàng "Bài nháp". */
describe('chữ hộp xác nhận bỏ nháp chờ lượt chấm', () => {
  it('có đủ vi và en, đúng câu đã duyệt', () => {
    expect(vi.writing.compose.discardHeldNote).toBe('Bài này đang chờ lượt chấm và sẽ không được chấm nữa.');
    expect(en.writing.compose.discardHeldNote).toBe('This essay is waiting for a grading slot and will no longer be graded.');
  });
});
