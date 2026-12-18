import { describe, expect, it } from 'vitest';
import en from './locales/en.json';
import vi from './locales/vi.json';

/**
 * Trên máy Android thật (Hermes), count = 1 với tiếng Việt vẫn tra dạng `_one`; thiếu `_one` thì màn hiện nguyên key
 * (gặp ở "Lỗi hay gặp" của Lịch sử bài viết).
 * Quy ước: mọi key `_other` có `_one` đi kèm ở cả vi và en.
 */
function missingOne(node: unknown, path: string, out: string[]) {
  if (!node || typeof node !== 'object') return;
  const obj = node as Record<string, unknown>;
  for (const [k, v] of Object.entries(obj)) {
    const p = path ? `${path}.${k}` : k;
    if (k.endsWith('_other') && !(`${k.slice(0, -'_other'.length)}_one` in obj)) out.push(p);
    missingOne(v, p, out);
  }
}

describe('i18n: dạng số nhiều', () => {
  it.each([
    ['vi', vi],
    ['en', en],
  ])('%s.json: mọi key _other có _one đi kèm', (_lang, json) => {
    const out: string[] = [];
    missingOne(json, '', out);
    expect(out).toEqual([]);
  });
});
