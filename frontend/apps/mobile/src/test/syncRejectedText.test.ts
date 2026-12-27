import { describe, expect, it } from 'vitest';
import vi from '../core/infrastructure/i18n/locales/vi.json';
import en from '../core/infrastructure/i18n/locales/en.json';

describe('chữ báo bản ghi bị từ chối (sync.rejected)', () => {
  const keys = ['expired_one', 'expired_other', 'invalid_one', 'invalid_other', 'report_one', 'report_other', 'draftCopy_one', 'draftCopy_other', 'draftHeld_one', 'draftHeld_other'] as const;

  it('đủ khoá ở cả vi và en, có số lượng', () => {
    for (const k of keys) {
      expect(vi.sync.rejected[k]).toContain('{{count}}');
      expect(en.sync.rejected[k]).toContain('{{count}}');
    }
  });

  it('tiếng Việt chuẩn mực: "Vui lòng", không "mình/nhé/nha/Hãy", không chấm than', () => {
    for (const k of keys) {
      const text = vi.sync.rejected[k];
      expect(text).toContain('Vui lòng');
      expect(text).not.toMatch(/\b(mình|nhé|nha|Hãy)\b|!/u);
    }
  });
});
