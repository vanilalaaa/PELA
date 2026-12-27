import { describe, expect, it } from 'vitest';
import type { TFunction } from 'i18next';
import en from '../core/infrastructure/i18n/locales/en.json';
import vi from '../core/infrastructure/i18n/locales/vi.json';
import { pendingMessage } from '../features/profile/presentation/pendingMessage';

/** `t` tối giản trên bộ chuỗi thật: tra key theo đường dẫn, chọn `_one`/`_other`, thay `{{x}}`. */
function fakeT(json: unknown): TFunction {
  return ((key: string, opts: Record<string, unknown> = {}) => {
    const get = (k: string) => k.split('.').reduce<unknown>((n, p) => (n as Record<string, unknown> | undefined)?.[p], json);
    const plural = typeof opts.count === 'number' ? (opts.count === 1 ? '_one' : '_other') : '';
    const raw = get(key + plural) ?? get(key);
    if (typeof raw !== 'string') throw new Error(`thiếu key ${key}`);
    return raw.replace(/\{\{(\w+)\}\}/g, (_m, k: string) => String(opts[k]));
  }) as unknown as TFunction;
}

const kinds = { lesson: 2, listening: 0, challenge: 1, report: 1 };

describe('pendingMessage', () => {
  it('liệt kê theo loại, bỏ loại không có (vi)', () => {
    expect(pendingMessage(fakeT(vi), { kind: 'pending', count: 4, kinds }, 'logout')).toBe(
      'Còn dữ liệu chưa đồng bộ: 2 bài học, 1 thử thách, 1 báo lỗi. Nếu đăng xuất bây giờ, dữ liệu này sẽ mất.',
    );
    expect(pendingMessage(fakeT(vi), { kind: 'pending', count: 4, kinds }, 'delete')).toContain('Nếu xóa tài khoản bây giờ');
  });

  it('en dùng số ít và số nhiều', () => {
    expect(pendingMessage(fakeT(en), { kind: 'pending', count: 4, kinds }, 'logout')).toBe(
      'Some data has not been synced: 2 lessons, 1 challenge, 1 report. If you log out now, this data will be lost.',
    );
  });

  it('không có số theo loại → câu chung', () => {
    expect(pendingMessage(fakeT(vi), { kind: 'pending', count: null }, 'logout')).toBe(
      'Còn dữ liệu chưa đồng bộ. Nếu đăng xuất bây giờ, dữ liệu này sẽ mất.',
    );
    expect(pendingMessage(fakeT(vi), { kind: 'pending', count: 2, kinds: { lesson: 0, listening: 0, challenge: 0, report: 0 } }, 'delete')).toBe(
      'Còn dữ liệu chưa đồng bộ. Nếu xóa tài khoản bây giờ, dữ liệu này sẽ mất.',
    );
  });
});
