import { describe, expect, it } from 'vitest';
import en from '../core/infrastructure/i18n/locales/en.json';
import vi from '../core/infrastructure/i18n/locales/vi.json';

/** Luyện nghe rỗng (cấp chưa có bài nghe) không dùng chữ "Lộ trình đang được chuẩn bị" của màn Lộ trình. */
describe('chữ trạng thái rỗng của Luyện nghe', () => {
  it.each([
    ['vi', vi],
    ['en', en],
  ] as const)('%s: có chữ riêng cho chủ đề, bài nghe và lời nhắn, khác chữ của Lộ trình', (_, d) => {
    const titles = [d.listening.topics.emptyTitle, d.listening.clips.emptyTitle];
    for (const title of titles) {
      expect(title).toBeTruthy();
      expect(title).not.toBe(d.learning.state.emptyTitle);
    }
    expect(d.listening.emptyBody).toBeTruthy();
    expect(d.listening.emptyBody).not.toBe(d.learning.state.emptyBody);
  });
});
